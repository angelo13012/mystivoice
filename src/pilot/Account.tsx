import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { pilotAuth } from "./firebase";
import { request } from "./api";
export function Account({
  user,
  refresh,
}: {
  user: User | null;
  refresh: () => void;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [status, setStatus] = useState(""),
    [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setStatus("");
    try {
      await f();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  };
  if (user)
    return (
      <section className="pilot-card">
        <h1>Vérifie ton adresse</h1>
        <p>
          Un lien de vérification est généré par Firebase Emulator. Ce pilote
          local n’envoie pas de véritable e-mail.
        </p>
        <p>{user.email}</p>
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await user.reload();
              await user.getIdToken(true);
              if (!user.emailVerified)
                setStatus("Adresse pas encore vérifiée.");
              refresh();
            })
          }
        >
          Adresse vérifiée, continuer
        </button>
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await sendEmailVerification(user);
              setStatus("Lien de vérification généré dans l’émulateur.");
            })
          }
        >
          Renvoyer le lien
        </button>
        <button onClick={() => void signOut(pilotAuth)}>Déconnexion</button>
        <p role="status">{status}</p>
      </section>
    );
  return (
    <form
      className="pilot-card"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          if (register) {
            const a = await request<{ invited: boolean }>("/invite", "POST", {
              email,
            });
            if (!a.invited)
              throw new Error(
                "Ce pilote est uniquement accessible sur invitation.",
              );
            const { user } = await createUserWithEmailAndPassword(
              pilotAuth,
              email,
              password,
            );
            await sendEmailVerification(user);
          } else await signInWithEmailAndPassword(pilotAuth, email, password);
          refresh();
        });
      }}
    >
      <h1>{register ? "Créer mon compte" : "Retrouve ta voix"}</h1>
      <p>Pilote privé • aucune inscription publique.</p>
      <label>
        Adresse e-mail
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </label>
      <label>
        Mot de passe
        <input
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          value={password}
          minLength={8}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <button className="pilot-primary" disabled={busy}>
        {register ? "M’inscrire" : "Me connecter"}
      </button>
      <button type="button" onClick={() => setRegister(!register)}>
        {register ? "J’ai déjà un compte" : "Créer un compte invité"}
      </button>
      <button
        type="button"
        disabled={!email || busy}
        onClick={() =>
          void run(async () => {
            await sendPasswordResetEmail(pilotAuth, email);
            setStatus(
              "Si le compte existe, un lien est généré dans l’émulateur.",
            );
          })
        }
      >
        Mot de passe oublié
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
