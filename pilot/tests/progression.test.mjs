import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adult,
  normalizedText,
  revealProgress,
} from "../server/progression.mjs";
test("thresholds, consent, combined exchange and call credits", () => {
  const r = {
    users: ["a", "b"],
    accepted: { a: true, b: true },
    exchanges: 20,
    verifiedCallSeconds: 0,
  };
  assert.equal(revealProgress(r, false).revealed, false);
  assert.equal(revealProgress(r, true).revealed, true);
  assert.equal(revealProgress({ ...r, accepted: { a: true } }, true).stage, 4);
  assert.equal(
    revealProgress({ ...r, exchanges: 25, verifiedCallSeconds: 450 }, false)
      .revealed,
    true,
  );
  assert.equal(
    revealProgress({ ...r, exchanges: 0, verifiedCallSeconds: 420 }, true)
      .revealed,
    true,
  );
});
test("actual adulthood and anti-duplicate normalization", () => {
  const now = new Date("2027-01-02T00:00:00Z");
  assert.equal(adult("2009-01-03", now), false);
  assert.equal(adult("2009-01-02", now), true);
  assert.equal(adult("2000-02-31", now), false);
  assert.equal(normalizedText(" Écoute!!    MOI "), "ecoute moi");
});
