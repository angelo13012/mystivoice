import { useEffect, useState } from "react";
import { Heart, X, MapPin, AudioLines } from "lucide-react";
import { personPath, request } from "./api";
import type { Person } from "./api";
import { SecureMedia } from "./Media";
export function Discover({ onMatch }: { onMatch: () => void }) {
  const [list, setList] = useState<Person[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [status, setStatus] = useState("Chargement…"),
    [busy, setBusy] = useState(false);
  const fetchPage = async (next?: string) => {
    setBusy(true);
    try {
      const result = await request<{
        profiles: Person[];
        cursor: string | null;
      }>("/discover" + (next ? "?cursor=" + encodeURIComponent(next) : ""));
      setList(result.profiles);
      setCursor(result.cursor);
      setStatus(
        result.profiles.length
          ? ""
          : "Aucun nouveau profil compatible sur cette page.",
      );
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void fetchPage();
  }, []);
  const p = list[0];
  const act = async (like: boolean) => {
    if (!p || busy) return;
    setBusy(true);
    try {
      const r = await request<{ matched: boolean }>(
        personPath(p.id) + (like ? "/like" : "/pass"),
        "POST",
      );
      setList((old) => old.slice(1));
      if (r.matched) {
        setStatus("Vos voix se sont trouvées.");
        onMatch();
      } else setStatus("");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="pilot-title">
        <small>ÉCOUTE. RESSENS. DÉCOUVRE.</small>
        <h1>
          Une voix.
          <br />
          Une rencontre.
        </h1>
      </div>
      {p ? (
        <article className="pilot-card pilot-discovery">
          <div className="pilot-portrait">
            <SecureMedia path={personPath(p.id) + "/photo"} kind="photo" />
            <div>
              <h2>
                {p.name}, {p.age} ans
              </h2>
              <p>
                <MapPin size={16} /> {p.city}
              </p>
            </div>
          </div>
          <p>
            {p.intent} · {p.interests}
          </p>
          <p>
            <AudioLines size={17} /> Sa présentation vocale
          </p>
          <SecureMedia path={personPath(p.id) + "/voice"} kind="audio" />
          <div className="pilot-actions">
            <button disabled={busy} onClick={() => void act(false)}>
              <X /> Passer
            </button>
            <button
              className="pilot-primary"
              disabled={busy}
              onClick={() => void act(true)}
            >
              <Heart /> Aimer
            </button>
          </div>
        </article>
      ) : (
        <section className="pilot-card">
          <p>{status || "Tu as découvert les profils de cette page."}</p>
          {cursor && (
            <button disabled={busy} onClick={() => void fetchPage(cursor)}>
              Page suivante
            </button>
          )}
          <button disabled={busy} onClick={() => void fetchPage()}>
            Actualiser
          </button>
        </section>
      )}
      {p && status && <p role="status">{status}</p>}
    </>
  );
}
