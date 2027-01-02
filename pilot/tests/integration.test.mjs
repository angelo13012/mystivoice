import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import {
  initializeTestEnvironment,
  assertFails,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ref, getBytes, uploadBytes } from "firebase/storage";
import { db, bucket, auth } from "../server/firebase.mjs";
import { readFile } from "node:fs/promises";
const projectId = "demo-meetvoice-pilot",
  authBase =
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:",
  emulator = "http://127.0.0.1:9099/emulator/v1/projects/" + projectId,
  base = "http://127.0.0.1:8787/pilot-api";
const password = "OnlyEmulatorTest!729";
async function authCall(action, body) {
  const r = await fetch(authBase + action + "?key=local-emulator-only", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return [r.status, await r.json()];
}
async function create(email) {
  const [status, s] = await authCall("signUp", {
    email,
    password,
    returnSecureToken: true,
  });
  assert.equal(status, 200, JSON.stringify(s));
  return { email, id: s.localId, token: s.idToken };
}
async function verify(u) {
  const [status] = await authCall("sendOobCode", {
    requestType: "VERIFY_EMAIL",
    idToken: u.token,
  });
  assert.equal(status, 200);
  const data = await fetch(emulator + "/oobCodes").then((r) => r.json());
  const code = data.oobCodes.findLast(
    (x) => x.email === u.email && x.requestType === "VERIFY_EMAIL",
  );
  assert.ok(code);
  const [s, v] = await authCall("update", { oobCode: code.oobCode });
  assert.equal(s, 200, JSON.stringify(v));
  const [login, t] = await authCall("signInWithPassword", {
    email: u.email,
    password,
    returnSecureToken: true,
  });
  assert.equal(login, 200);
  u.token = t.idToken;
  return u;
}
async function call(u, path, method = "GET", data, expected = 200) {
  const binary = Buffer.isBuffer(data?.bytes);
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(u ? { Authorization: "Bearer " + u.token } : {}),
      ...(data
        ? { "Content-Type": binary ? data.mime : "application/json" }
        : {}),
    },
    body: data ? (binary ? data.bytes : JSON.stringify(data)) : undefined,
  });
  const type = r.headers.get("content-type");
  const out = type?.includes("json")
    ? await r.json()
    : Buffer.from(await r.arrayBuffer());
  assert.equal(
    r.status,
    expected,
    `${method} ${path}: ${JSON.stringify(out).slice(0, 200)}`,
  );
  return out;
}
const person = (u) => "/people/" + u.id;
const png = await sharp({
  create: { width: 600, height: 800, channels: 3, background: "#25218a" },
})
  .composite([
    {
      input: Buffer.from(
        '<svg width="600" height="800"><rect x="120" y="200" width="230" height="420" fill="#d5b5a2"/><circle cx="300" cy="270" r="92" fill="#ecb890"/><rect x="180" y="390" width="240" height="300" fill="#c4126f"/></svg>',
      ),
    },
  ])
  .png()
  .toBuffer();
function wav(seconds) {
  const rate = 8000,
    bytes = Buffer.alloc(44 + rate * seconds * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  return bytes;
}
const valid = {
  name: "Profil test",
  birth: "1998-05-01",
  city: "Marseille",
  gender: "Femme",
  preference: "Tout le monde",
  intent: "Relation sérieuse",
  interests: "Cinéma",
};
test(
  "Three accounts, real emulator authentication, guarded media and consent, reciprocal chat, blocks, storage/firestore rules",
  { timeout: 180000 },
  async () => {
    // A fresh start only; never run against anything but this locally fixed project.
    const env = await initializeTestEnvironment({
      projectId,
      firestore: {
        host: "127.0.0.1",
        port: 8080,
        rules: await readFile(
          new URL("../firestore.rules", import.meta.url),
          "utf8",
        ),
      },
      storage: {
        host: "127.0.0.1",
        port: 9199,
        rules: await readFile(
          new URL("../storage.rules", import.meta.url),
          "utf8",
        ),
      },
    });
    try {
      const a = await create("pilot-a@example.test"),
        b = await create("pilot-b@example.test"),
        c = await create("pilot-c@example.test"),
        outsider = await create("outside@example.test");
      await call(null, "/me", "GET", undefined, 401);
      await call(a, "/me", "GET", undefined, 403);
      await verify(a);
      await verify(b);
      await verify(c);
      await verify(outsider);
      await call(outsider, "/me", "GET", undefined, 403);
      await call(a, "/me", "PUT", { ...valid, birth: "2015-01-01" }, 400);
      for (const [u, name] of [
        [a, "Alice"],
        [b, "Benoit"],
        [c, "Charlie"],
      ]) {
        await call(u, "/me", "PUT", { ...valid, name });
        await call(u, "/me/photo", "PUT", { bytes: png, mime: "image/png" });
        await call(
          u,
          "/me/voice",
          "PUT",
          { bytes: wav(2), mime: "audio/wav" },
          400,
        );
        await call(u, "/me/voice", "PUT", {
          bytes: wav(16),
          mime: "audio/wav",
        });
        assert.equal((await call(u, "/me")).profile.ready, true);
      }
      const discovery = await call(a, "/discover");
      assert.equal(discovery.profiles.length, 2);
      assert.equal(discovery.profiles[0].birth, undefined);
      assert.equal(discovery.profiles[0].photoVersion, undefined);
      const original = await call(b, person(b) + "/photo");
      const blurred = await call(a, person(b) + "/photo?stage=5");
      assert.notDeepEqual(blurred, original);
      const raw = (await db.doc("pilotUsers/" + b.id).get()).data();
      const storagePath = `private/${b.id}/${raw.photoVersion}/photo-5.jpg`;
      const fake = env.authenticatedContext(a.id, { email_verified: true });
      await assertFails(getDoc(doc(fake.firestore(), "pilotUsers", b.id)));
      await assertFails(
        setDoc(doc(fake.firestore(), "pilotUsers", a.id), { premium: true }),
      );
      await assertFails(getBytes(ref(fake.storage(), storagePath)));
      await assertFails(uploadBytes(ref(fake.storage(), storagePath), png));
      assert.equal((await call(a, person(b) + "/like", "POST")).matched, false);
      await call(
        a,
        person(b) + "/messages",
        "POST",
        { text: "Bonjour !" },
        403,
      );
      assert.equal((await call(b, person(a) + "/like", "POST")).matched, true);
      await call(c, person(b) + "/messages", "GET", undefined, 403);
      // Third account cannot call or obtain the matched pair's SDP. No arbitrary duration.
      const ab = person(b) + "/call",
        ba = person(a) + "/call";
      await call(c, person(b) + "/call/start", "POST", {}, 403);
      await call(c, person(a) + "/call", "GET", undefined, 403);
      let ring = await call(a, ab + "/start", "POST", {});
      assert.equal(ring.status, "ringing");
      assert.equal(ring.offer, null);
      assert.equal((await call(b, "/calls/incoming")).call.id, ring.id);
      await call(a, ab + "/accept", "POST", { id: ring.id }, 403);
      await call(
        a,
        ab + "/heartbeat",
        "POST",
        { id: ring.id, connected: true, seconds: 900 },
        409,
      );
      const refused = await call(b, ba + "/decline", "POST", { id: ring.id });
      assert.equal(refused.status, "ended");
      assert.equal(refused.creditedSeconds, 0);
      assert.equal((await call(a, "/calls/incoming")).call, null);
      // A call can be started again after refusal.
      ring = await call(a, ab + "/start", "POST", {});
      const accepted = await call(b, ba + "/accept", "POST", { id: ring.id });
      assert.equal(accepted.status, "connecting");
      const offer = {
        type: "offer",
        sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
      };
      const answer = { type: "answer", sdp: offer.sdp };
      await call(
        b,
        ba + "/offer",
        "POST",
        { id: ring.id, description: offer },
        403,
      );
      await call(
        a,
        ab + "/offer",
        "POST",
        {
          id: ring.id,
          description: { ...offer, sdp: offer.sdp + "m=video 9 RTP/AVP 1\r\n" },
        },
        400,
      );
      await call(a, ab + "/offer", "POST", { id: ring.id, description: offer });
      assert.equal((await call(b, ba)).offer.sdp, offer.sdp);
      assert.equal((await call(a, ab)).offer, null);
      await call(b, ba + "/answer", "POST", {
        id: ring.id,
        description: answer,
      });
      await call(a, ab + "/heartbeat", "POST", {
        id: ring.id,
        connected: true,
        seconds: 999999,
      });
      await delay(1100);
      await call(a, ab + "/heartbeat", "POST", {
        id: ring.id,
        connected: true,
        seconds: 999999,
      });
      assert.equal(
        (await call(a, person(b) + "/messages")).progress.seconds,
        0,
      );
      await call(b, ba + "/heartbeat", "POST", {
        id: ring.id,
        connected: true,
      });
      await delay(1200);
      await call(a, ab + "/heartbeat", "POST", {
        id: ring.id,
        connected: true,
      });
      assert.ok((await call(a, person(b) + "/messages")).progress.seconds >= 1);
      const ended = await call(b, ba + "/end", "POST", { id: ring.id });
      assert.equal(ended.status, "ended");
      assert.equal(ended.offer, null);
      assert.equal(ended.answer, null);
      assert.ok(ended.creditedSeconds < 10);
      await call(a, ab + "/heartbeat", "POST", {
        id: ring.id,
        connected: true,
        seconds: 999999,
      });
      assert.equal(
        (await call(a, person(b) + "/messages")).progress.seconds,
        ended.creditedSeconds,
      );
      console.log("PILOT_CALL_SERVER_OK");

      await call(a, person(b) + "/consent", "POST", { accept: true }, 409);
      await call(a, person(b) + "/messages", "POST", {
        text: "Salut bonjour unique initial",
      });
      await call(b, person(a) + "/messages", "POST", {
        text: "Salut à toi, réponse initiale",
      });
      await delay(600);
      await call(a, person(b) + "/messages", "POST", {
        text: "SALUT BONJOUR unique initial !",
      });
      await call(b, person(a) + "/messages", "POST", {
        text: "SALUT à toi reponse initiale!!",
      });
      assert.equal(
        (await call(a, person(b) + "/messages")).progress.messages,
        2,
      );
      const vocal = await call(a, person(b) + "/messages", "POST", {
        bytes: wav(2),
        mime: "audio/wav",
      });
      assert.deepEqual(
        await call(b, person(a) + "/message-audio/" + vocal.id),
        wav(2),
      );
      await call(
        c,
        person(a) + "/message-audio/" + vocal.id,
        "GET",
        undefined,
        403,
      );
      // 24 more reciprocated turns = 50 messages; repeated content does not advance.
      for (let i = 0; i < 24; i++) {
        await delay(550);
        await call(a, person(b) + "/messages", "POST", {
          text: "Voici un échange original numéro " + i + " sur ma passion.",
        });
        await call(b, person(a) + "/messages", "POST", {
          text: "Réponse sincère et distincte numéro " + i + " pour toi.",
        });
      }
      let progress = (await call(a, person(b) + "/messages")).progress;
      assert.equal(progress.messages, 50);
      assert.equal(progress.stage, 4);
      assert.equal(progress.eligible, true);
      assert.notDeepEqual(await call(a, person(b) + "/photo"), original);
      await call(a, person(b) + "/consent", "POST", { accept: true });
      assert.notDeepEqual(await call(a, person(b) + "/photo"), original);
      await call(b, person(a) + "/consent", "POST", { accept: true });
      assert.deepEqual(await call(a, person(b) + "/photo"), original);
      await call(b, person(a) + "/consent", "POST", { accept: false });
      assert.notDeepEqual(await call(a, person(b) + "/photo"), original);
      await call(b, person(a) + "/consent", "POST", { accept: true });
      await call(b, "/me/photo", "PUT", { bytes: png, mime: "image/png" });
      assert.equal(
        (await call(a, person(b) + "/messages")).progress.revealed,
        false,
      );
      const [login, t] = await authCall("signInWithPassword", {
        email: a.email,
        password,
        returnSecureToken: true,
      });
      assert.equal(login, 200);
      a.token = t.idToken;
      assert.equal(
        (await call(a, person(b) + "/messages")).messages.length,
        53,
      );
      assert.equal((await call(a, "/matches")).matches.length, 1);
      await call(a, person(b) + "/report", "POST", {
        reason: "Test du système",
      });
      // Concurrent calls from the same user are denied; a block revokes signaling and both locks.
      await call(a, person(c) + "/like", "POST");
      await call(c, person(a) + "/like", "POST");
      const activeRing = await call(a, ab + "/start", "POST", {});
      await call(a, person(c) + "/call/start", "POST", {}, 409);
      await call(b, ba + "/accept", "POST", { id: activeRing.id });
      await call(a, ab + "/offer", "POST", {
        id: activeRing.id,
        description: offer,
      });
      await call(b, ba + "/answer", "POST", {
        id: activeRing.id,
        description: answer,
      });
      await call(b, person(a) + "/block", "POST");
      await call(a, ab, "GET", undefined, 403);
      await call(
        a,
        ab + "/heartbeat",
        "POST",
        { id: activeRing.id, connected: true },
        403,
      );
      const closed = (
        await db.doc("pilotRelations/" + [a.id, b.id].sort().join("~")).get()
      ).data().call;
      assert.equal(closed.status, "ended");
      assert.equal(closed.offer, undefined);
      assert.equal((await call(a, "/calls/incoming")).call, null);
      const nextRing = await call(a, person(c) + "/call/start", "POST", {});
      await call(c, person(a) + "/call/decline", "POST", { id: nextRing.id });
      console.log("PILOT_CALL_BLOCK_AND_LOCK_OK");
      await call(a, person(b) + "/photo", "GET", undefined, 403);
      await call(a, person(b) + "/messages", "GET", undefined, 403);
      await call(
        a,
        person(b) + "/message-audio/" + vocal.id,
        "GET",
        undefined,
        403,
      );
      assert.equal(
        (await call(a, "/matches")).matches.some((x) => x.profile.id === b.id),
        false,
      );
      await call(b, "/me", "DELETE");
      await call(b, "/me", "GET", undefined, 401);
      assert.equal((await db.doc("pilotUsers/" + b.id).get()).exists, false);
      assert.equal(
        (await bucket.getFiles({ prefix: `private/${b.id}/` }))[0].length,
        0,
      );
      console.log("PILOT_INTEGRATION_OK");
    } finally {
      await env.cleanup();
    }
  },
);
