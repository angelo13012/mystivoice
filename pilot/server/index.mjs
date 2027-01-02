import { createHash } from "node:crypto";
import http from "node:http";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { db, auth, bucket, identity, fail, allowed } from "./firebase.mjs";
import { savePhoto, saveAudio, mediaResponse } from "./media.mjs";
import { adult, normalizedText, revealProgress } from "./progression.mjs";
import { callAction, incomingCall, revokeCall } from "./calls.mjs";
const users = db.collection("pilotUsers"),
  relations = db.collection("pilotRelations");
const key = (a, b) => [a, b].sort().join("~");
const relation = (a, b) => relations.doc(key(a, b));
function id(s) {
  if (typeof s !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(s))
    fail(400, "Identifiant invalide.");
  return s;
}
function str(v, max = 160) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function gender(v) {
  return ["Femme", "Homme", "Non-binaire", "Tout le monde"].includes(v)
    ? v
    : "";
}
const safeProfile = (uid, p) => ({
  id: uid,
  name: p.name,
  age: p.age,
  city: p.city,
  gender: p.gender,
  intent: p.intent,
  interests: p.interests,
  hasPhoto: !!p.photoVersion,
  hasVoice: !!p.voiceVersion,
  updatedAt: p.updatedAt || 0,
});
function compatible(a, b) {
  return (
    a.city.toLowerCase() === b.city.toLowerCase() &&
    (a.preference === "Tout le monde" || a.preference === b.gender) &&
    (b.preference === "Tout le monde" || b.preference === a.gender)
  );
}
function active(r) {
  return r?.matched === true && !r.blocked && !r.closed;
}
const rate = new Map();
function throttle(uid, path) {
  const k = uid + ":" + path;
  const now = Date.now();
  const previous = rate.get(k);
  const limit = path.includes("/messages") ? 180 : 120;
  const current =
    previous && now - previous.start < 60_000
      ? previous
      : { start: now, count: 0 };
  if (++current.count > limit) fail(429, "Réessaie dans une minute.");
  rate.set(k, current);
}
async function body(req, max = 5 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > max) fail(413, "Fichier trop volumineux.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function json(req) {
  try {
    return JSON.parse((await body(req, 32768)).toString());
  } catch (e) {
    if (e.status) throw e;
    fail(400, "Données invalides.");
  }
}
const output = (res, data, status = 200) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
};
async function profile(uid) {
  const p = (await users.doc(uid).get()).data();
  if (!p) fail(409, "Complète ton profil.");
  return p;
}
async function access(uid, other, matched = false) {
  id(other);
  if (uid === other) fail(400, "Profil identique.");
  const [a, b, r] = await Promise.all([
    profile(uid),
    profile(other),
    relation(uid, other).get(),
  ]);
  const rel = r.data();
  if (rel?.blocked || rel?.closed) fail(403, "Connexion indisponible.");
  if (matched && !active(rel)) fail(403, "Match requis.");
  if (!active(rel) && (!a.ready || !b.ready || !compatible(a, b)))
    fail(403, "Profil indisponible.");
  return { a, b, rel };
}
const score = (r, a, b) => {
  if (!r) return revealProgress({ users: [] }, false);
  const versions = [a?.photoVersion, b?.photoVersion].sort().join("~");
  return revealProgress(
    { ...r, accepted: r.consentVersions === versions ? r.accepted : {} },
    a?.premium === true && b?.premium === true,
  );
};
async function transactRelation(uid, other, fn) {
  id(other);
  if (uid === other) fail(400, "Profil identique.");
  const ref = relation(uid, other);
  return db.runTransaction(async (tx) => {
    const [pa, pb, snap] = await Promise.all([
      tx.get(users.doc(uid)),
      tx.get(users.doc(other)),
      tx.get(ref),
    ]);
    const a = pa.data(),
      b = pb.data();
    if (!a?.ready || !b?.ready) fail(409, "Profil indisponible.");
    const r = snap.data() || {
      users: [uid, other].sort(),
      likes: {},
      accepted: {},
      exchanges: 0,
      verifiedCallSeconds: 0,
      hashes: {},
      pending: "",
      matched: false,
      blocked: false,
      closed: false,
    };
    if (r.blocked || r.closed) fail(403, "Connexion indisponible.");
    return fn(tx, ref, r, a, b);
  });
}
async function deleteAccount(uid) {
  // Revoke future access first, even if a later cleanup fails.
  await db.doc(`disabled/${uid}`).set({ at: Date.now() });
  await users.doc(uid).set({ ready: false }, { merge: true });
  const refs = await relations.where("users", "array-contains", uid).get();
  for (const s of refs.docs) {
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(s.ref)).data();
      if (current) {
        await revokeCall(tx, current, "deleted");
        tx.set(s.ref, {
          ...current,
          blocked: true,
          closed: true,
          accepted: {},
        });
      }
    });
    await db.recursiveDelete(s.ref);
    await bucket.deleteFiles({ prefix: `messages/${s.id}/` });
  }
  await bucket.deleteFiles({ prefix: `private/${uid}/` });
  for (const field of ["from", "to"]) {
    const reports = await db
      .collection("pilotReports")
      .where(field, "==", uid)
      .get();
    for (const report of reports.docs) await report.ref.delete();
  }
  await users.doc(uid).delete();
  await auth.deleteUser(uid);
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    const path = url.pathname.replace(/^\/pilot-api/, "");
    const method = req.method;
    if (path === "/health" && method === "GET")
      return output(res, {
        environment: "local-emulator",
        project: "demo-meetvoice-pilot",
        publicRegistration: false,
      });
    if (path === "/invite" && method === "POST") {
      const { email } = await json(req);
      return output(res, { invited: allowed.has(str(email).toLowerCase()) });
    }
    const uid = await identity(req);
    throttle(uid, path.replace(/\/[A-Za-z0-9_-]{15,}/g, "/:id"));
    if (path === "/me" && method === "GET") {
      const p = (await users.doc(uid).get()).data();
      return output(res, {
        id: uid,
        profile: p
          ? {
              ...safeProfile(uid, p),
              birth: p.birth,
              preference: p.preference,
              ready: p.ready,
              readReceipts: p.readReceipts !== false,
            }
          : null,
      });
    }
    if (path === "/me" && method === "PUT") {
      const b = await json(req);
      if (!adult(str(b.birth, 10)))
        fail(400, "MeetVoice est réservé aux adultes.");
      const name = str(b.name, 40),
        city = str(b.city, 60),
        g = gender(b.gender),
        preference = gender(b.preference);
      if (!name || !city || !g || g === "Tout le monde" || !preference)
        fail(400, "Informations de profil manquantes.");
      const birth = b.birth,
        now = new Date(),
        date = new Date(birth + "T00:00:00Z");
      const age =
        now.getUTCFullYear() -
        date.getUTCFullYear() -
        (now.toISOString().slice(5, 10) < birth.slice(5, 10) ? 1 : 0);
      const ref = users.doc(uid);
      await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data() || {};
        tx.set(ref, {
          name,
          city,
          cityKey: city.toLowerCase(),
          birth,
          age,
          gender: g,
          preference,
          intent: str(b.intent, 80),
          interests: str(b.interests, 300),
          readReceipts: b.readReceipts !== false,
          photoVersion: old.photoVersion || "",
          voiceVersion: old.voiceVersion || "",
          ready: !!old.photoVersion && !!old.voiceVersion,
          premium: old.premium === true,
          updatedAt: Date.now(),
        });
      });
      return output(res, { ok: true });
    }
    if (path === "/me" && method === "DELETE") {
      await deleteAccount(uid);
      return output(res, { ok: true });
    }
    if (path === "/me/photo" && method === "PUT") {
      await profile(uid);
      const version = await savePhoto(uid, await body(req));
      const ref = users.doc(uid);
      const previous = await db.runTransaction(async (tx) => {
        const p = (await tx.get(ref)).data();
        if (!p) fail(409, "Profil supprimé.");
        tx.update(ref, {
          photoVersion: version,
          ready: !!p.voiceVersion,
          updatedAt: Date.now(),
        });
        return p.photoVersion;
      });
      if (previous)
        await bucket.deleteFiles({
          prefix: "private/" + uid + "/" + previous + "/",
        });
      return output(res, { ok: true });
    }
    if (path === "/me/voice" && method === "PUT") {
      await profile(uid);
      const version = crypto.randomUUID();
      await saveAudio(
        `private/${uid}/${version}/intro`,
        await body(req),
        req.headers["content-type"] || "",
        true,
      );
      const ref = users.doc(uid);
      const previous = await db.runTransaction(async (tx) => {
        const p = (await tx.get(ref)).data();
        if (!p) fail(409, "Profil supprimé.");
        tx.update(ref, {
          voiceVersion: version,
          ready: !!p.photoVersion,
          updatedAt: Date.now(),
        });
        return p.voiceVersion;
      });
      if (previous)
        await bucket.deleteFiles({
          prefix: "private/" + uid + "/" + previous + "/",
        });
      return output(res, { ok: true });
    }
    if (path === "/discover" && method === "GET") {
      const a = await profile(uid);
      if (!a.ready) fail(409, "Ajoute une photo et une voix.");
      let q = users
        .where("cityKey", "==", a.cityKey)
        .where("ready", "==", true)
        .orderBy(FieldPath.documentId())
        .limit(12);
      const cursor = url.searchParams.get("cursor");
      if (cursor) q = q.startAfter(id(cursor));
      const snap = await q.get();
      const list = [];
      for (const doc of snap.docs) {
        const b = doc.data();
        if (doc.id === uid || !compatible(a, b)) continue;
        const r = (await relation(uid, doc.id).get()).data();
        if (!r?.blocked && !r?.closed && !r?.likes?.[uid] && !r?.passes?.[uid])
          list.push(safeProfile(doc.id, b));
      }
      return output(res, {
        profiles: list,
        cursor: snap.size === 12 ? snap.docs.at(-1).id : null,
      });
    }
    if (path === "/matches" && method === "GET") {
      const snap = await relations
        .where("users", "array-contains", uid)
        .limit(100)
        .get();
      const matches = [];
      for (const d of snap.docs) {
        const r = d.data();
        if (!active(r)) continue;
        const other = r.users.find((x) => x !== uid);
        const a = await profile(uid),
          b = (await users.doc(other).get()).data();
        if (b?.ready)
          matches.push({
            profile: safeProfile(other, b),
            progress: score(r, a, b),
            lastMessage: r.lastMessage || "",
            accepted:
              r.consentVersions ===
                [a.photoVersion, b.photoVersion].sort().join("~") &&
              !!r.accepted?.[uid],
          });
      }
      return output(res, { matches });
    }
    if (path === "/calls/incoming" && method === "GET")
      return output(res, { call: await incomingCall(uid) });
    const callRoute = path.match(
      /^\/people\/([A-Za-z0-9_-]+)\/call(?:\/(start|accept|decline|offer|answer|heartbeat|end))?$/,
    );
    if (callRoute) {
      const [, other, command] = callRoute;
      if (method === "GET" && !command)
        return output(
          res,
          await transactRelation(uid, other, (tx, ref, r) =>
            callAction(tx, ref, r, uid, other, "read"),
          ),
        );
      if (method === "POST" && command) {
        const payload = await json(req);
        return output(
          res,
          await transactRelation(uid, other, (tx, ref, r) =>
            callAction(tx, ref, r, uid, other, command, payload),
          ),
        );
      }
      fail(405, "Méthode non autorisée.");
    }
    const route = path.match(
      /^\/people\/([A-Za-z0-9_-]+)\/(photo|voice|like|pass|messages|message-audio|consent|block|report|close|typing|read)(?:\/([A-Za-z0-9_-]+))?$/,
    );
    if (!route) fail(404, "Route inconnue.");
    const [, other, action, extra] = route;
    if ((action === "photo" || action === "voice") && method === "GET") {
      let b,
        stage = 5;
      if (uid === other) b = await profile(uid);
      else {
        const state = await access(uid, other);
        b = state.b;
        stage = active(state.rel) ? score(state.rel, state.a, b).stage : 0;
      }
      if (action === "photo" && b.photoVersion)
        return await mediaResponse(
          res,
          `private/${other}/${b.photoVersion}/photo-${stage}.jpg`,
        );
      if (action === "voice" && b.voiceVersion)
        return await mediaResponse(
          res,
          `private/${other}/${b.voiceVersion}/intro`,
        );
      fail(404, "Média manquant.");
    }
    if ((action === "like" || action === "pass") && method === "POST")
      return output(
        res,
        await transactRelation(uid, other, (tx, ref, r, a, b) => {
          if (!compatible(a, b)) fail(403, "Profil indisponible.");
          if (action === "pass") r.passes = { ...r.passes, [uid]: true };
          else r.likes = { ...r.likes, [uid]: true };
          r.matched = !!(r.likes[uid] && r.likes[other]);
          tx.set(ref, r);
          return { matched: r.matched };
        }),
      );
    if (
      (action === "block" && method === "POST") ||
      (action === "close" && method === "POST")
    )
      return output(
        res,
        await transactRelation(uid, other, async (tx, ref, r) => {
          await revokeCall(tx, r, "blocked");
          r.blocked = action === "block";
          r.closed = true;
          r.accepted = {};
          tx.set(ref, r);
          return { ok: true };
        }),
      );
    if (action === "report" && method === "POST") {
      await access(uid, other);
      const b = await json(req);
      const reason = str(b.reason, 500);
      if (!reason) fail(400, "Motif requis.");
      await db.collection("pilotReports").add({
        from: uid,
        to: other,
        reason,
        createdAt: Date.now(),
        state: "pending",
      });
      return output(res, { ok: true });
    }
    if (action === "consent" && method === "POST") {
      const b = await json(req);
      return output(
        res,
        await transactRelation(uid, other, (tx, ref, r, a, p) => {
          if (!active(r)) fail(403, "Match requis.");
          if (b.accept === true && !score(r, a, p).eligible)
            fail(409, "Progression insuffisante.");
          const versions = [a.photoVersion, p.photoVersion].sort().join("~");
          r.accepted = {
            ...(r.consentVersions === versions ? r.accepted : {}),
            [uid]: b.accept === true,
          };
          r.consentVersions = versions;
          tx.set(ref, r);
          return score(r, a, p);
        }),
      );
    }
    if (action === "messages" && method === "GET") {
      const { a, b, rel } = await access(uid, other, true);
      let q = relation(uid, other)
        .collection("messages")
        .orderBy("at", "desc")
        .orderBy(FieldPath.documentId(), "desc")
        .limit(100);
      const cursor = url.searchParams.get("before");
      if (cursor) {
        const snap = await relation(uid, other)
          .collection("messages")
          .doc(id(cursor))
          .get();
        if (snap.exists) q = q.startAfter(snap);
      }
      const s = await q.get();
      return output(res, {
        messages: s.docs.map((d) => ({ id: d.id, ...d.data() })).reverse(),
        profile: safeProfile(other, b),
        progress: score(rel, a, b),
        accepted:
          rel.consentVersions ===
            [a.photoVersion, b.photoVersion].sort().join("~") &&
          !!rel.accepted?.[uid],
        typing: Date.now() - (rel.typing?.[other] || 0) < 5000,
        lastRead: b.readReceipts !== false ? rel.read?.[other] || 0 : null,
        cursor: s.size === 100 ? s.docs.at(-1).id : null,
      });
    }
    if (action === "message-audio" && method === "GET") {
      await access(uid, other, true);
      const doc = await relation(uid, other)
        .collection("messages")
        .doc(id(extra))
        .get();
      if (!doc.exists || doc.data().type !== "audio")
        fail(404, "Vocal absent.");
      return await mediaResponse(res, `messages/${key(uid, other)}/${extra}`);
    }
    if ((action === "typing" || action === "read") && method === "POST")
      return output(
        res,
        await transactRelation(uid, other, (tx, ref, r) => {
          if (!active(r)) fail(403, "Match requis.");
          r[action] = { ...r[action], [uid]: Date.now() };
          tx.set(ref, r);
          return { ok: true };
        }),
      );
    if (action === "messages" && method === "POST") {
      const mime = req.headers["content-type"] || "",
        isAudio = mime.startsWith("audio/");
      const b = isAudio ? null : await json(req);
      const text = isAudio ? "" : str(b.text, 1500);
      if (!isAudio && !text) fail(400, "Message vide.");
      await access(uid, other, true);
      const msg = relation(uid, other).collection("messages").doc();
      if (isAudio)
        await saveAudio(
          `messages/${key(uid, other)}/${msg.id}`,
          await body(req, 3 * 1024 * 1024),
          mime,
        );
      return output(
        res,
        await transactRelation(uid, other, (tx, ref, r, a, p) => {
          if (!active(r)) fail(403, "Match requis.");
          const at = Date.now();
          const message = {
            sender: uid,
            type: isAudio ? "audio" : "text",
            text,
            at,
          };
          const normalized = normalizedText(text);
          const hash = createHash("sha256").update(normalized).digest("hex");
          if (
            !isAudio &&
            normalized.length >= 8 &&
            !r.hashes?.[uid]?.includes(hash) &&
            at - (r.lastCount?.[uid] || 0) >= 500
          ) {
            r.hashes = {
              ...r.hashes,
              [uid]: [...(r.hashes?.[uid] || []), hash].slice(-150),
            };
            r.lastCount = { ...r.lastCount, [uid]: at };
            if (r.pending === other) {
              r.exchanges = (r.exchanges || 0) + 2;
              r.pending = "";
            } else r.pending = uid;
          }
          r.lastMessage = isAudio ? "Message vocal" : text;
          r.lastAt = at;
          tx.create(msg, message);
          tx.set(ref, r);
          return { id: msg.id, progress: score(r, a, p) };
        }),
      );
    }
    fail(405, "Action non disponible.");
  } catch (error) {
    if (!res.headersSent)
      output(
        res,
        { error: error.status ? error.message : "Erreur du serveur de test." },
        error.status || 500,
      );
    if (!error.status) console.error(error.message);
  }
});
server.listen(8787, "127.0.0.1", () =>
  console.log("MEETVOICE_LOCAL_API_READY"),
);
