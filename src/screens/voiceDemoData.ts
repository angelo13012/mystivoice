export const demoProfiles = [
  { id: "lina", name: "Lina", age: 26, city: "Marseille", intention: "Relation sérieuse", tags: ["Voyage", "Musique", "Cuisine"], quote: "J’aime les conversations qui font oublier l’heure.", seconds: 12, color: "#b881ff" },
  { id: "theo", name: "Théo", age: 27, city: "La Ciotat", intention: "Relation sérieuse", tags: ["Photo", "Cinéma", "Sport"], quote: "Un café au soleil et une balade près de la mer.", seconds: 12, color: "#71b7d4" },
  { id: "maya", name: "Maya", age: 25, city: "Aix-en-Provence", intention: "On verra bien", tags: ["Lecture", "Danse", "Voyage"], quote: "Si tu as une bonne blague, tu marques déjà des points !", seconds: 10, color: "#e392c9" },
] as const;
export type DemoProfile = typeof demoProfiles[number];
export type DemoMatch = { id: DemoProfile["id"]; count: number; consent: boolean };
export const audioSrc = (id: DemoProfile["id"]) => `/demo-audio/${id}.mp3`;
export const threshold = (premium: boolean) => premium ? 20 : 50;
export function revealProgress(messages: number, premium: boolean, consent: boolean, matched: boolean) {
  const total = threshold(premium);
  const count = Math.max(0, Math.floor(messages));
  const pct = matched && consent ? Math.min(100, Math.floor(count / total * 100)) : 0;
  const stage = Math.min(5, Math.floor(pct / 20));
  return { total, pct, stage, revealed: matched && consent && count >= total, left: Math.max(0, total-count) };
}
export function photoSrc(id: DemoProfile["id"], messages: number, premium: boolean, consent: boolean, matched: boolean) {
  if (!consent || !matched) return undefined;
  return `/demo-photos/${id}-${revealProgress(messages,premium,consent,matched).stage}.webp`;
}
