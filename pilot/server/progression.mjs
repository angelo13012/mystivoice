// A shared photograph privilege uses the slower entitlement of the two users.
// A Premium user cannot buy a faster disclosure of a free user's photograph.
export function revealProgress(match, bothPremium = false) {
  const messages = Math.max(0, match.exchanges || 0);
  const seconds = Math.max(0, match.verifiedCallSeconds || 0);
  const fraction = Math.min(
    1,
    messages / (bothPremium ? 20 : 50) + seconds / (bothPremium ? 420 : 900),
  );
  const accepted = match.accepted || {};
  const revealed = fraction >= 1 && match.users.every((uid) => accepted[uid]);
  return {
    fraction,
    stage: revealed ? 5 : Math.min(4, Math.floor(fraction * 5 + 1e-8)),
    revealed,
    eligible: fraction >= 1,
    remaining: Math.ceil(Math.max(0, 1 - fraction) * (bothPremium ? 20 : 50)),
    messages,
    seconds,
    bothPremium,
  };
}
export function normalizedText(s) {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function adult(birth, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return false;
  const d = new Date(birth + "T00:00:00Z");
  if (Number.isNaN(+d) || d.toISOString().slice(0, 10) !== birth) return false;
  const age =
    today.getUTCFullYear() -
    d.getUTCFullYear() -
    (today.getUTCMonth() < d.getUTCMonth() ||
    (today.getUTCMonth() === d.getUTCMonth() &&
      today.getUTCDate() < d.getUTCDate())
      ? 1
      : 0);
  return age >= 18 && age <= 100;
}
