import assert from "node:assert/strict";
import { chromium as pw } from "playwright";
import chromium from "@sparticuz/chromium";
import sharp from "sharp";
const root = "http://127.0.0.1:5173/?pilot=local",
  auth = "http://127.0.0.1:9099",
  base = "http://127.0.0.1:8787/pilot-api";
const password = "OnlyEmulatorTest!729";
async function authCall(command, data) {
  const r = await fetch(
    auth +
      "/identitytoolkit.googleapis.com/v1/accounts:" +
      command +
      "?key=local-emulator-only",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  assert.equal(r.status, 200, command);
  return r.json();
}
function wav(seconds) {
  const rate = 8000,
    b = Buffer.alloc(44 + rate * seconds * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(b.length - 44, 40);
  return b;
}
const photo = await sharp({
  create: { width: 600, height: 800, channels: 3, background: "#563774" },
})
  .png()
  .toBuffer();
async function request(
  u,
  path,
  method = "GET",
  body,
  mime = "application/json",
) {
  const r = await fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + u.token,
      ...(body === undefined ? {} : { "Content-Type": mime }),
    },
    body:
      body === undefined
        ? undefined
        : mime === "application/json"
          ? JSON.stringify(body)
          : body,
  });
  const data = await r.json();
  assert.equal(r.status, 200, path + " " + JSON.stringify(data));
  return data;
}
async function account(email, name) {
  const a = await authCall("signUp", {
    email,
    password,
    returnSecureToken: true,
  });
  await authCall("sendOobCode", {
    requestType: "VERIFY_EMAIL",
    idToken: a.idToken,
  });
  const codes = await fetch(
    auth + "/emulator/v1/projects/demo-meetvoice-pilot/oobCodes",
  ).then((r) => r.json());
  const code = codes.oobCodes.findLast(
    (x) => x.email === email && x.requestType === "VERIFY_EMAIL",
  );
  assert.ok(code);
  await authCall("update", { oobCode: code.oobCode });
  const b = await authCall("signInWithPassword", {
    email,
    password,
    returnSecureToken: true,
  });
  const u = { email, name, id: b.localId, token: b.idToken };
  await request(u, "/me", "PUT", {
    name,
    birth: "1999-05-07",
    city: "Marseille",
    gender: "Femme",
    preference: "Tout le monde",
    intent: "Relation sérieuse",
    interests: "Cinéma",
  });
  await request(u, "/me/photo", "PUT", photo, "image/png");
  await request(u, "/me/voice", "PUT", wav(16), "audio/wav");
  return u;
}
const a = await account("pilot-a@example.test", "Alice pilote"),
  b = await account("pilot-b@example.test", "Benoit pilote");
await request(a, "/people/" + b.id + "/like", "POST");
await request(b, "/people/" + a.id + "/like", "POST");
const executablePath = await chromium.executablePath();
const args = [
  ...chromium.args.filter((x) => !x.includes("single-process")),
  "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream",
];
// Optional local-only test workaround for a sandbox where mDNS/loopback is unavailable.
if (process.env.MV_LOCAL_ICE === "1")
  args.push(
    "--allow-loopback-in-peer-connection",
    "--disable-features=AudioServiceOutOfProcess,IsolateOrigins,site-per-process,WebRtcHideLocalIpsWithMdns",
  );
const browser = await pw.launch({ executablePath, args, headless: true });
const errors = [];
async function device(u, partner) {
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 },
    permissions: ["microphone"],
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("same key"))
      errors.push(m.text());
  });
  page.on("response", async (r) => {
    if (
      r.url().includes("/pilot-api/people/") &&
      r.url().includes("/call") &&
      (r.request().method() === "POST" || !r.ok())
    ) {
      const data = await r.json().catch(() => ({}));
      const desc =
        r.request().method() === "POST"
          ? r.request().postDataJSON()?.description
          : undefined;
      if (desc?.sdp)
        console.log(
          "ICE_CANDIDATES",
          u.name,
          desc.type,
          (desc.sdp.match(/^a=candidate:/gm) || []).length,
          (desc.sdp.match(/ typ host /g) || []).length,
        );
      console.log(
        "CALL_API",
        u.name,
        r.request().method(),
        r.url().split("/call").at(-1),
        r.status(),
        data.status || data.error || "",
        data.creditedSeconds ?? "",
      );
    }
  });
  await page.goto(root);
  await page.getByLabel("Adresse e-mail").fill(u.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await page.getByRole("navigation").waitFor();
  await page.getByRole("button", { name: "Connexions", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(partner.name) }).click();
  await page
    .getByRole("button", { name: "Appel vocal", exact: true })
    .waitFor();
  return { ctx, page, name: u.name, user: u, partner };
}
let devices = [];
try {
  devices = await Promise.all([device(a, b), device(b, a)]);
  const [da, db] = devices;
  console.log("CALL_UI_TWO_MATCHED_ACCOUNTS_OK");
  await da.page
    .getByRole("button", { name: "Appel vocal", exact: true })
    .click();
  await da.page.getByRole("button", { name: "Appeler", exact: true }).click();
  await db.page.getByText("Appel vocal entrant", { exact: true }).waitFor();
  await db.page.locator(".pilot-incoming").click();
  await db.page.getByRole("button", { name: "Accepter", exact: true }).click();
  for (const d of devices) {
    await d.page
      .getByText("Audio connecté", { exact: true })
      .waitFor({ timeout: 45000 });
    await d.page.waitForFunction(
      () =>
        Number(
          document
            .querySelector('audio[aria-label="Audio distant"]')
            ?.getAttribute("data-received-bytes"),
        ) > 100,
      undefined,
      { timeout: 20000 },
    );
  }
  console.log("PILOT_WEBRTC_BIDIRECTIONAL_AUDIO_OK");
  await da.page.getByRole("button", { name: "Couper le microphone" }).click();
  await da.page
    .getByRole("button", { name: "Réactiver le microphone" })
    .click();
  await da.page.waitForFunction(
    () =>
      Number(
        document
          .querySelector('[aria-label="Durée validée"]')
          ?.textContent?.split(":")
          .at(-1),
      ) >= 4,
    undefined,
    { timeout: 25000 },
  );
  await da.page
    .getByRole("button", { name: "Raccrocher", exact: true })
    .click();
  await db.page.getByText("Appel terminé.", { exact: true }).waitFor();
  const progress = (await request(a, "/people/" + b.id + "/messages")).progress;
  assert.ok(progress.seconds >= 4 && progress.seconds < 60);
  for (const d of devices)
    await d.page
      .getByRole("button", { name: "Retour à la conversation" })
      .click();
  await da.page
    .getByRole("button", { name: "Appel vocal", exact: true })
    .click();
  await da.page.getByRole("button", { name: "Rappeler", exact: true }).click();
  await db.page.getByText("Appel vocal entrant", { exact: true }).waitFor();
  await db.page.locator(".pilot-incoming").click();
  await db.page.getByRole("button", { name: "Refuser", exact: true }).click();
  await da.page.getByText("Appel refusé.", { exact: true }).waitFor();
  assert.equal(
    (await request(a, "/people/" + b.id + "/messages")).progress.seconds,
    progress.seconds,
  );
  for (const d of devices)
    await d.page
      .getByRole("button", { name: "Retour à la conversation" })
      .click();
  await da.page.getByLabel("Ton message").fill("Après notre appel vocal.");
  await da.page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await db.page
    .locator(".pilot-bubble")
    .filter({ hasText: "Après notre appel vocal." })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("PILOT_WEBRTC_DURATION_REFUSAL_OK", progress.seconds);
} catch (e) {
  for (const d of devices)
    console.log(
      "CALL_DEBUG",
      d.name,
      await d.page
        .locator(".pilot-call-card")
        .innerText()
        .catch(() => "(no call card)"),
    );
  throw e;
} finally {
  await browser.close();
}
