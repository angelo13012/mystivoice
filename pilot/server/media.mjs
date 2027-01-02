import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const exec = promisify(execFile);
import sharp from "sharp";
import { bucket, fail } from "./firebase.mjs";
export async function savePhoto(uid, bytes) {
  if (!bytes.length || bytes.length > 5 * 1024 * 1024)
    fail(400, "Photo de 5 Mo maximum.");
  let base;
  try {
    base = await sharp(bytes, { limitInputPixels: 20_000_000 })
      .rotate()
      .resize(600, 800, { fit: "cover", position: "attention" })
      .jpeg({ quality: 87 })
      .toBuffer();
  } catch {
    fail(400, "Photo non reconnue.");
  }
  const stages = [65, 40, 25, 14, 7, 0];
  const version = crypto.randomUUID();
  // Generate only fixed server-owned paths, strip metadata, bake blur into pixels.
  await Promise.all(
    stages.map(async (blur, i) => {
      const jpeg =
        i === 5
          ? base
          : i === 0
            ? await sharp(
                await sharp(base)
                  .resize(6, 8, { fit: "fill" })
                  .raw()
                  .toBuffer(),
                { raw: { width: 6, height: 8, channels: 3 } },
              )
                .resize(600, 800, { fit: "fill", kernel: "linear" })
                .blur(25)
                .jpeg({ quality: 84 })
                .toBuffer()
            : await sharp(base).blur(blur).jpeg({ quality: 84 }).toBuffer();
      await bucket
        .file(`private/${uid}/${version}/photo-${i}.jpg`)
        .save(jpeg, {
          resumable: false,
          metadata: {
            contentType: "image/jpeg",
            cacheControl: "private, no-store",
          },
        });
    }),
  );
  return version;
}
export async function saveAudio(path, bytes, mime, intro = false) {
  if (
    !bytes.length ||
    bytes.length > 3 * 1024 * 1024 ||
    !/^audio\/(webm|mp4|ogg|mpeg|wav|x-wav)(;.*)?$/.test(mime)
  )
    fail(400, "Audio invalide (3 Mo maximum).");
  const folder = await mkdtemp(join(tmpdir(), "meetvoice-audio-"));
  try {
    const file = join(folder, "clip");
    await writeFile(file, bytes);
    const { stdout } = await exec(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type:format=duration",
        "-of",
        "json",
        file,
      ],
      { timeout: 8000, maxBuffer: 16384 },
    );
    const info = JSON.parse(stdout);
    let duration = Number(info.format?.duration);
    if (!Number.isFinite(duration)) {
      const { stdout: packets } = await exec(
        "ffprobe",
        [
          "-v",
          "error",
          "-select_streams",
          "a:0",
          "-show_entries",
          "packet=pts_time,duration_time",
          "-of",
          "csv=p=0",
          file,
        ],
        { timeout: 8000, maxBuffer: 512000 },
      );
      duration = Math.max(
        0,
        ...packets
          .trim()
          .split("\n")
          .map((row) => {
            const [start, len] = row.split(",").map(Number);
            return Number.isFinite(start)
              ? start + (Number.isFinite(len) ? len : 0)
              : 0;
          }),
      );
    }
    if (
      !info.streams?.length ||
      info.streams.some((x) => x.codec_type !== "audio") ||
      !Number.isFinite(duration) ||
      duration < (intro ? 14.5 : 0.9) ||
      duration > 31
    )
      fail(400, "Durée ou format audio invalide.");
  } catch (e) {
    if (e.status) throw e;
    fail(400, "Audio illisible.");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  // Never publish a lasting URL; server streams bytes after checking the current relation.
  await bucket
    .file(path)
    .save(bytes, {
      resumable: false,
      metadata: {
        contentType: mime.split(";")[0],
        cacheControl: "private, no-store",
      },
    });
}
export async function mediaResponse(res, path) {
  const file = bucket.file(path);
  let bytes, metadata;
  try {
    [[bytes], [metadata]] = await Promise.all([
      file.download(),
      file.getMetadata(),
    ]);
  } catch {
    fail(404, "Média indisponible.");
  }
  res.writeHead(200, {
    "Content-Type": metadata.contentType || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(bytes);
}
