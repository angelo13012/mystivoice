import assert from "node:assert/strict";
import { chromium as pw } from "playwright";
import chromium from "@sparticuz/chromium";
import sharp from "sharp";
const root = "http://127.0.0.1:5173/?pilot=local";
const auth = "http://127.0.0.1:9099";
const executablePath = await chromium.executablePath();
const browser = await pw.launch({
  executablePath,
  args: [
    ...chromium.args.filter((x) => !x.includes("single-process")),
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
  headless: true,
});
const photo = await sharp({
  create: { width: 600, height: 800, channels: 3, background: "#563774" },
})
  .composite([
    {
      input: Buffer.from(
        '<svg width="600" height="800"><circle cx="300" cy="240" r="100" fill="#d5b5a2"/><rect x="160" y="355" width="280" height="350" fill="#bd76dc" rx="80"/></svg>',
      ),
    },
  ])
  .png()
  .toBuffer();
const errors = [];
async function device(email, name) {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    permissions: ["microphone"],
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(root);
  await page.getByRole("button", { name: "Créer un compte invité" }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("OnlyEmulatorTest!729");
  await page.getByRole("button", { name: "M’inscrire" }).click();
  await page.getByRole("heading", { name: "Vérifie ton adresse" }).waitFor();
  let code;
  for (let i = 0; i < 20 && !code; i++) {
    const codes = await fetch(
      auth + "/emulator/v1/projects/demo-meetvoice-pilot/oobCodes",
    ).then((r) => r.json());
    code = codes.oobCodes.findLast(
      (x) => x.email === email && x.requestType === "VERIFY_EMAIL",
    );
    if (!code) await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(code);
  const v = await fetch(
    auth +
      "/identitytoolkit.googleapis.com/v1/accounts:update?key=local-emulator-only",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oobCode: code.oobCode }),
    },
  );
  assert.equal(v.status, 200);
  await page
    .getByRole("button", { name: "Adresse vérifiée, continuer" })
    .click();
  await page.getByRole("heading", { name: "Ton profil" }).waitFor();
  await page.getByLabel("Prénom", { exact: true }).fill(name);
  await page.getByLabel("Date de naissance").fill("1999-05-07");
  await page.getByLabel("Photo", { exact: true }).setInputFiles({
    name: "portrait-test.png",
    mimeType: "image/png",
    buffer: photo,
  });
  await page.getByRole("button", { name: "Enregistrer ma voix" }).click();
  await page.getByText("Enregistrement…", { exact: false }).waitFor();
  await page.waitForTimeout(16200);
  await page.getByRole("button", { name: "Arrêter l'enregistrement" }).click();
  await page.getByLabel("Réécouter ma présentation").waitFor();
  await page.getByRole("button", { name: "Enregistrer mon profil" }).click();
  await page.getByRole("navigation").waitFor({ timeout: 20000 });
  return { context, page, name };
}
try {
  const [a, b] = await Promise.all([
    device("pilot-a@example.test", "Alice pilote"),
    device("pilot-b@example.test", "Benoit pilote"),
  ]);
  console.log("PILOT_BROWSER_ACCOUNTS_AND_MEDIA_OK");
  for (const [d, partner] of [
    [a, b],
    [b, a],
  ]) {
    const heading = d.page.getByRole("heading", {
      name: new RegExp(partner.name),
    });
    try {
      await heading.waitFor({ timeout: 2000 });
    } catch {
      const refresh = d.page.getByRole("button", {
        name: "Actualiser",
        exact: true,
      });
      await refresh.click({ timeout: 3000 }).catch(() => {});
      await heading.waitFor();
    }
  }
  await a.page.getByRole("button", { name: "Aimer" }).click();
  await b.page.getByRole("button", { name: "Aimer" }).click();
  await a.page.getByRole("button", { name: "Connexions", exact: true }).click();
  await b.page.getByRole("button", { name: "Connexions", exact: true }).click();
  await a.page.getByRole("button", { name: /Benoit pilote/ }).click();
  await b.page.getByRole("button", { name: /Alice pilote/ }).click();
  console.log("PILOT_BROWSER_MATCH_OK");
  await a.page.getByLabel("Ton message").fill("Bonjour du premier téléphone !");
  await Promise.all([
    a.page.waitForResponse(
      (r) =>
        r.url().endsWith("/messages") &&
        r.request().method() === "POST" &&
        r.ok(),
    ),
    a.page.getByRole("button", { name: "Envoyer", exact: true }).click(),
  ]);
  await b.page
    .locator(".pilot-bubble")
    .filter({ hasText: "Bonjour du premier téléphone !" })
    .waitFor();
  await b.page
    .getByLabel("Ton message")
    .fill("Réponse depuis le deuxième téléphone.");
  await Promise.all([
    b.page.waitForResponse(
      (r) =>
        r.url().endsWith("/messages") &&
        r.request().method() === "POST" &&
        r.ok(),
    ),
    b.page.getByRole("button", { name: "Envoyer", exact: true }).click(),
  ]);
  await a.page
    .locator(".pilot-bubble")
    .filter({ hasText: "Réponse depuis le deuxième téléphone." })
    .waitFor();
  await a.page.getByText("2 messages réciproques", { exact: true }).waitFor();
  await a.page
    .screenshot({
      path: "/tmp/mv-pilot-chat.png",
      fullPage: true,
      timeout: 5000,
    })
    .catch(() => {});
  await b.page.reload();
  await b.page.getByRole("button", { name: "Connexions", exact: true }).click();
  await b.page.getByRole("button", { name: /Alice pilote/ }).click();
  await b.page
    .locator(".pilot-bubble")
    .filter({ hasText: "Bonjour du premier téléphone !" })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("PILOT_BROWSER_TWO_CONTEXTS_OK");
} finally {
  await browser.close();
}
