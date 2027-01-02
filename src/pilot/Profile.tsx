import { useState } from "react";
import { VoiceRecorder } from "../components/ui/VoiceRecorder";
import type { VoiceRecording } from "../components/ui/VoiceRecorder";
import { request, personPath } from "./api";
import type { Me } from "./api";
import { SecureMedia } from "./Media";
export function Profile({
  me,
  uid,
  refresh,
}: {
  me: Me | null;
  uid: string;
  refresh: () => Promise<void>;
}) {
  const [name, setName] = useState(me?.name || ""),
    [birth, setBirth] = useState(me?.birth || ""),
    [city, setCity] = useState(me?.city || "Marseille"),
    [gender, setGender] = useState(me?.gender || "Femme"),
    [preference, setPreference] = useState(me?.preference || "Tout le monde"),
    [intent, setIntent] = useState(me?.intent || "Relation sérieuse"),
    [interests, setInterests] = useState(me?.interests || ""),
    [readReceipts, setRead] = useState(me?.readReceipts ?? true),
    [photo, setPhoto] = useState<File | null>(null),
    [record, setRecord] = useState<VoiceRecording | null>(null),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setStatus("");
    try {
      await request("/me", "PUT", {
        name,
        birth,
        city,
        gender,
        preference,
        intent,
        interests,
        readReceipts,
      });
      if (photo) await request("/me/photo", "PUT", photo);
      if (record) {
        if (record.seconds < 15 || record.seconds > 30)
          throw new Error("Enregistre une présentation de 15 à 30 secondes.");
        await request("/me/voice", "PUT", record.blob);
      }
      setPhoto(null);
      setRecord(null);
      await refresh();
      setStatus("Profil sauvegardé.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="pilot-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h1>Ton profil</h1>
      <p>
        Photo originale et voix sauvegardées dans le stockage privé du pilote.
        Âge déclaré, pas encore vérifié par pièce d’identité.
      </p>
      <label>
        Prénom
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={40}
        />
      </label>
      <label>
        Date de naissance
        <input
          type="date"
          value={birth}
          onChange={(e) => setBirth(e.target.value)}
          required
        />
      </label>
      <label>
        Ville
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          required
        />
      </label>
      <label>
        Genre
        <select value={gender} onChange={(e) => setGender(e.target.value)}>
          {["Femme", "Homme", "Non-binaire"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Rencontrer
        <select
          value={preference}
          onChange={(e) => setPreference(e.target.value)}
        >
          {["Tout le monde", "Femme", "Homme", "Non-binaire"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Intentions
        <input value={intent} onChange={(e) => setIntent(e.target.value)} />
      </label>
      <label>
        Centres d’intérêt
        <textarea
          value={interests}
          onChange={(e) => setInterests(e.target.value)}
        />
      </label>
      <label>
        Photo
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setPhoto(e.target.files?.[0] || null)}
        />
      </label>
      {me?.hasPhoto && (
        <div className="pilot-preview">
          <SecureMedia
            path={personPath(uid) + "/photo"}
            kind="photo"
            revision={me.updatedAt}
          />
        </div>
      )}
      <p>Présentation vocale (15 à 30 secondes)</p>
      <VoiceRecorder value={record} onChange={setRecord} disabled={busy} />
      {me?.hasVoice && !record && (
        <SecureMedia
          path={personPath(uid) + "/voice"}
          kind="audio"
          revision={me.updatedAt}
        />
      )}
      <label className="pilot-check">
        <input
          type="checkbox"
          checked={readReceipts}
          onChange={(e) => setRead(e.target.checked)}
        />{" "}
        Autoriser les confirmations de lecture
      </label>
      <button className="pilot-primary" disabled={busy}>
        Enregistrer mon profil
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
