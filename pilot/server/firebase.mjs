import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
// Deliberate hard stop: this pilot is not deployable to a real Firebase project.
const projectId = "demo-meetvoice-pilot";
for (const [name, value] of Object.entries({
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  STORAGE_EMULATOR_HOST: "http://127.0.0.1:9199",
})) {
  if (process.env[name] && process.env[name] !== value)
    throw new Error("Pilot can only reach local emulators");
  process.env[name] = value;
}
process.env.GCLOUD_PROJECT = projectId;
const app = initializeApp({
  projectId,
  storageBucket: projectId + ".appspot.com",
});
export const db = getFirestore(app),
  auth = getAuth(app),
  bucket = getStorage(app).bucket();
export const allowed = new Set(
  (
    process.env.PILOT_EMAILS ||
    "pilot-a@example.test,pilot-b@example.test,pilot-c@example.test"
  )
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export async function identity(req) {
  const match = req.headers.authorization?.match(/^Bearer (\S+)$/);
  if (!match) fail(401, "Connexion requise.");
  let token;
  try {
    token = await auth.verifyIdToken(match[1], true);
  } catch {
    fail(401, "Session invalide ou expirée.");
  }
  if (!token.email_verified || !allowed.has(token.email?.toLowerCase()))
    fail(403, "Adresse vérifiée et invitation requises.");
  if ((await db.doc(`disabled/${token.uid}`).get()).exists)
    fail(403, "Compte désactivé.");
  return token.uid;
}
