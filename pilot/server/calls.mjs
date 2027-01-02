import { randomUUID } from "node:crypto";
import { db, fail } from "./firebase.mjs";

const RING_MS = 30_000,
  SETUP_MS = 35_000,
  LEASE_MS = 14_000,
  FRESH_MS = 5_000,
  MAX_CALL_MS = 30 * 60_000;
const lockRef = (uid) => db.collection("pilotCallLocks").doc(uid);
export const ongoing = (call) =>
  !!call && ["ringing", "connecting", "active"].includes(call.status);
export function expiresAt(call, now) {
  if (call.status === "ringing") return call.createdAt + RING_MS;
  if (!call.answer || !call.everActive) return call.acceptedAt + SETUP_MS;
  const beats = call.beats || {};
  return Math.min(
    call.acceptedAt + MAX_CALL_MS,
    ...call.users.map((u) => (beats[u]?.at || call.acceptedAt) + LEASE_MS),
  );
}
const finished = (call, reason, now) => ({
  id: call.id,
  users: call.users,
  from: call.from,
  to: call.to,
  status: "ended",
  createdAt: call.createdAt,
  acceptedAt: call.acceptedAt || 0,
  endedAt: now,
  creditedMs: call.creditedMs || 0,
  reason,
});
export function safeCall(call, uid) {
  if (!call) return null;
  const active = ongoing(call) && call.status !== "ringing";
  return {
    id: call.id,
    from: call.from,
    to: call.to,
    status: call.status,
    createdAt: call.createdAt,
    acceptedAt: call.acceptedAt || 0,
    endedAt: call.endedAt || 0,
    reason: call.reason || "",
    creditedSeconds: Math.floor((call.creditedMs || 0) / 1000),
    // SDP contains network metadata; only share after acceptance, with the other party.
    offer: active && uid === call.to ? call.offer || null : null,
    answer: active && uid === call.from ? call.answer || null : null,
    offerStored: active && !!call.offer,
    answerStored: active && !!call.answer,
  };
}
function description(input, kind) {
  const s = input?.sdp;
  if (
    input?.type !== kind ||
    typeof s !== "string" ||
    s.length > 24000 ||
    !s.startsWith("v=0") ||
    !/^m=audio\s/m.test(s) ||
    /^m=(video|application)\s/m.test(s)
  )
    fail(400, "Signal audio invalide.");
  return { type: kind, sdp: s };
}

// Credit is derived from server elapsed time during overlapping, fresh, authenticated
// connection heartbeats; no client-supplied duration is accepted. This attests to
// bilateral participation, not independent proof of audio on a P2P network.
export function tickCall(call, uid, connected, now) {
  const old = call.beats || {},
    peers = call.users;
  const fresh = (map) =>
    peers.every(
      (u) => map[u]?.connected === true && now - map[u].at <= FRESH_MS,
    );
  const wasBoth = fresh(old);
  const beats = { ...old, [uid]: { at: now, connected: connected === true } };
  const both = fresh(beats);
  const increment =
    wasBoth && both && call.lastTick
      ? Math.max(0, Math.min(now - call.lastTick, 2500))
      : 0;
  return {
    call: {
      ...call,
      beats,
      lastTick: now,
      status: both ? "active" : "connecting",
      everActive: !!call.everActive || both,
      creditedMs: (call.creditedMs || 0) + increment,
    },
    increment,
  };
}
async function locks(tx, participants) {
  const refs = participants.map(lockRef);
  const values = await Promise.all(refs.map((ref) => tx.get(ref)));
  return refs.map((ref, i) => ({ ref, data: values[i].data() }));
}
function release(tx, slots, id) {
  for (const slot of slots) if (slot.data?.id === id) tx.delete(slot.ref);
}
function lease(tx, slots, call, relation, now) {
  const until = expiresAt(call, now);
  for (const slot of slots)
    tx.set(slot.ref, { id: call.id, relation, expiresAt: until });
}
export async function revokeCall(tx, r, reason, now = Date.now()) {
  if (!ongoing(r.call)) return;
  const slots = await locks(tx, r.call.users);
  release(tx, slots, r.call.id);
  r.call = finished(r.call, reason, now);
}
export async function callAction(
  tx,
  ref,
  r,
  uid,
  other,
  action,
  payload = {},
  now = Date.now(),
) {
  if (!r.matched || r.closed || r.blocked) fail(403, "Match actif requis.");
  const participants = [uid, other].sort();
  let call = r.call || null;
  const slots = await locks(tx, participants);
  let changed = false,
    expiredId = "";
  if (ongoing(call) && expiresAt(call, now) <= now) {
    expiredId = call.id;
    call = finished(
      call,
      call.status === "ringing" ? "no_answer" : "timeout",
      now,
    );
    changed = true;
  }
  if (action === "read") {
    if (changed) {
      release(tx, slots, expiredId);
      r.call = call;
      tx.set(ref, r);
    }
    return safeCall(call, uid);
  }
  if (action === "start") {
    if (ongoing(call)) fail(409, "Un appel est déjà en cours.");
    for (const slot of slots)
      if (slot.data && slot.data.id !== expiredId && slot.data.expiresAt > now)
        fail(409, "L’un de vous est déjà en appel.");
    call = {
      id: randomUUID(),
      users: participants,
      from: uid,
      to: other,
      status: "ringing",
      createdAt: now,
      acceptedAt: 0,
      creditedMs: 0,
      beats: {},
      lastTick: 0,
      everActive: false,
    };
    lease(tx, slots, call, ref.id, now);
    r.call = call;
    tx.set(ref, r);
    return safeCall(call, uid);
  }
  if (!call || payload.id !== call.id)
    fail(409, "Cet appel n’est plus disponible.");
  // A stale request cannot revive an expired call, even if a newer call owns a lock.
  if (!ongoing(call)) {
    if (changed) {
      release(tx, slots, expiredId);
      r.call = call;
      tx.set(ref, r);
    }
    return safeCall(call, uid);
  }
  if (
    slots.some(
      (slot) => slot.data?.id !== call.id || slot.data.expiresAt <= now,
    )
  ) {
    call = finished(call, "timeout", now);
    release(tx, slots, call.id);
    r.call = call;
    tx.set(ref, r);
    return safeCall(call, uid);
  }
  if (action === "end" || action === "decline") {
    if (action === "decline" && (call.status !== "ringing" || uid !== call.to))
      fail(403, "Seul le destinataire peut refuser l’appel entrant.");
    call = finished(call, action === "decline" ? "declined" : "ended", now);
    release(tx, slots, call.id);
    r.call = call;
    tx.set(ref, r);
    return safeCall(call, uid);
  }
  if (action === "accept") {
    if (call.status !== "ringing" || uid !== call.to)
      fail(403, "Acceptation réservée au destinataire.");
    call = { ...call, status: "connecting", acceptedAt: now };
  } else if (action === "offer") {
    if (call.status !== "connecting" || uid !== call.from || call.offer)
      fail(403, "Offre non autorisée.");
    call = { ...call, offer: description(payload.description, "offer") };
  } else if (action === "answer") {
    if (
      call.status !== "connecting" ||
      uid !== call.to ||
      !call.offer ||
      call.answer
    )
      fail(403, "Réponse non autorisée.");
    call = { ...call, answer: description(payload.description, "answer") };
  } else if (action === "heartbeat") {
    if (call.status === "ringing" || !call.offer || !call.answer)
      fail(409, "Négociation incomplète.");
    if (typeof payload.connected !== "boolean")
      fail(400, "État de connexion invalide.");
    const result = tickCall(call, uid, payload.connected, now);
    call = result.call;
    const totalMs =
      (r.verifiedCallSeconds || 0) * 1000 +
      (r.callRemainderMs || 0) +
      result.increment;
    r.verifiedCallSeconds = Math.floor(totalMs / 1000);
    r.callRemainderMs = totalMs % 1000;
  } else fail(404, "Action inconnue.");
  r.call = call;
  lease(tx, slots, call, ref.id, now);
  tx.set(ref, r);
  return safeCall(call, uid);
}
export async function incomingCall(uid) {
  const now = Date.now();
  const slot = (await lockRef(uid).get()).data();
  if (!slot || slot.expiresAt <= now) return null;
  const snap = await db.collection("pilotRelations").doc(slot.relation).get();
  const r = snap.data(),
    call = r?.call;
  if (
    !r?.matched ||
    r.blocked ||
    r.closed ||
    !ongoing(call) ||
    call.id !== slot.id ||
    !call.users.includes(uid) ||
    expiresAt(call, now) <= now
  )
    return null;
  const other = call.users.find((x) => x !== uid);
  const p = (await db.collection("pilotUsers").doc(other).get()).data();
  if (!p?.ready) return null;
  return {
    other,
    name: p.name,
    id: call.id,
    status: call.status,
    from: call.from,
    to: call.to,
  };
}
