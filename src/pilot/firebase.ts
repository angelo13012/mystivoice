import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
// Never point the experimental UI to production by changing an env flag.
if (
  !import.meta.env.DEV ||
  !["localhost", "127.0.0.1"].includes(location.hostname)
)
  throw new Error("Pilote local uniquement");
const app = initializeApp(
  {
    projectId: "demo-meetvoice-pilot",
    apiKey: "local-emulator-only",
    authDomain: "localhost",
  },
  "meetvoice-local-pilot",
);
export const pilotAuth = getAuth(app);
connectAuthEmulator(pilotAuth, "http://127.0.0.1:9099", {
  disableWarnings: true,
});
