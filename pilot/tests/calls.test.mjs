import { test } from "node:test";
import assert from "node:assert/strict";
import { tickCall, safeCall, expiresAt } from "../server/calls.mjs";
const initial = () => ({
  id: "test",
  users: ["a", "b"],
  from: "a",
  to: "b",
  status: "connecting",
  acceptedAt: 1000,
  createdAt: 500,
  offer: { type: "offer", sdp: "private" },
  answer: { type: "answer", sdp: "private" },
  beats: {},
  creditedMs: 0,
  lastTick: 0,
  everActive: false,
});
test("no unilateral, paused or client-declared call credits; capped overlapping server time", () => {
  let r = tickCall(initial(), "a", true, 2000);
  assert.equal(r.increment, 0);
  r = tickCall(r.call, "a", true, 4000);
  assert.equal(r.increment, 0);
  r = tickCall(r.call, "b", true, 4200);
  assert.equal(r.increment, 0);
  assert.equal(r.call.status, "active");
  r = tickCall(r.call, "a", true, 6200);
  assert.equal(r.increment, 2000);
  r = tickCall(r.call, "b", true, 8100);
  assert.equal(r.increment, 1900);
  r = tickCall(r.call, "a", false, 9000);
  assert.equal(r.increment, 0);
  assert.equal(r.call.status, "connecting");
  r = tickCall(r.call, "a", true, 10000);
  assert.equal(r.increment, 0);
  r = tickCall(r.call, "b", true, 21000);
  assert.equal(r.increment, 0);
  assert.equal(r.call.creditedMs, 3900);
});
test("only the opposite participant gets SDP after acceptance, ring and expiry", () => {
  const call = initial();
  assert.equal(safeCall({ ...call, status: "ringing" }, "b").offer, null);
  assert.equal(safeCall(call, "a").offer, null);
  assert.equal(safeCall(call, "b").answer, null);
  assert.equal(safeCall(call, "b").offer.sdp, "private");
  assert.equal(safeCall({ ...call, status: "ended" }, "a").answer, null);
  assert.equal(expiresAt({ ...call, status: "ringing" }, 0), 30500);
});
