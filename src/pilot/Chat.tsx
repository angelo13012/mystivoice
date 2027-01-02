import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Heart, Send, ShieldCheck, Phone } from "lucide-react";
import { request, personPath } from "./api";
import type { ChatData } from "./api";
import { SecureMedia } from "./Media";
import { VoiceRecorder } from "../components/ui/VoiceRecorder";
import type { VoiceRecording } from "../components/ui/VoiceRecorder";
export function Chat({
  uid,
  other,
  back,
  onCall,
}: {
  uid: string;
  other: string;
  back: () => void;
  onCall: (name: string) => void;
}) {
  const [data, setData] = useState<ChatData | null>(null),
    [text, setText] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [record, setRecord] = useState<VoiceRecording | null>(null),
    [voice, setVoice] = useState(false),
    [reveal, setReveal] = useState(-1),
    [older, setOlder] = useState<ChatData["messages"]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [reason, setReason] = useState("");
  const prev = useRef(false),
    lastTyping = useRef(0),
    lastRead = useRef(""),
    latest = useRef("");
  const path = personPath(other);
  useEffect(() => {
    let alive = true,
      pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const current = await request<ChatData>(path + "/messages");
        if (!alive) return;
        setData(current);
        setStatus("");
        if (!latest.current) {
          setCursor(current.cursor);
        }
        latest.current = current.messages.at(-1)?.id || "";
        if (current.progress.revealed && !prev.current) setReveal(3);
        prev.current = current.progress.revealed;
        const last = current.messages.at(-1);
        if (last && last.sender !== uid && lastRead.current !== last.id) {
          lastRead.current = last.id;
          void request(path + "/read", "POST").catch(() => {});
        }
      } catch (e) {
        if (alive) {
          setData(null);
          setOlder([]);
          setStatus((e as Error).message);
        }
      } finally {
        pending = false;
      }
    };
    void refresh();
    const t = setInterval(() => void refresh(), 2500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [path, uid]);
  useEffect(() => {
    if (reveal < 0) return;
    const t = setTimeout(() => setReveal((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [reveal]);
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setStatus("");
    try {
      await f();
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const messages = data
    ? [
        ...older.filter((m) => !data.messages.some((x) => x.id === m.id)),
        ...data.messages,
      ]
    : [];
  return (
    <>
      <button className="pilot-back" onClick={back}>
        <ArrowLeft /> Connexions
      </button>
      {!data ? (
        <p role="status">{status || "Synchronisation…"}</p>
      ) : (
        <section className="pilot-card">
          <div className="pilot-chathead">
            <div className="pilot-avatar">
              <SecureMedia
                path={path + "/photo"}
                kind="photo"
                revision={data.progress.stage + ":" + data.profile.updatedAt}
              />
            </div>
            <div>
              <h2>{data.profile.name}</h2>
              <small>{data.progress.messages} messages réciproques</small>
              <small>
                {Math.floor(data.progress.seconds / 60)} min{" "}
                {data.progress.seconds % 60} s d’appel
              </small>
            </div>
          </div>
          <button
            className="pilot-primary"
            onClick={() => onCall(data.profile.name)}
          >
            <Phone size={18} /> Appel vocal
          </button>
          <div className="pilot-progress">
            <i
              style={{ width: Math.round(data.progress.fraction * 100) + "%" }}
            />
          </div>
          <p>
            {data.progress.revealed
              ? "Vos sourires se sont dévoilés."
              : data.progress.eligible
                ? "Votre accord mutuel est nécessaire."
                : `${data.progress.remaining} messages équivalents restants (échanges et appels cumulés)`}
          </p>
          {data.progress.eligible && !data.progress.revealed && (
            <button
              className="pilot-primary"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  request(path + "/consent", "POST", {
                    accept: !data.accepted,
                  }),
                )
              }
            >
              <Heart />{" "}
              {data.accepted
                ? "Reporter le dévoilement"
                : "Accepter le dévoilement"}
            </button>
          )}
          {data.progress.revealed && (
            <button
              onClick={() =>
                void run(() =>
                  request(path + "/consent", "POST", { accept: false }),
                )
              }
            >
              Retirer mon accord pour les prochains accès
            </button>
          )}
          {reveal >= 0 && (
            <div className="pilot-reveal">
              <Heart size={55} />
              <h1>{reveal || "Une voix vous a rapprochés."}</h1>
            </div>
          )}
          <div className="pilot-log">
            {cursor && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const p = await request<ChatData>(
                      path + "/messages?before=" + encodeURIComponent(cursor),
                    );
                    setOlder((o) => [...p.messages, ...o]);
                    setCursor(p.cursor);
                  })
                }
              >
                Messages plus anciens
              </button>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={"pilot-bubble " + (m.sender === uid ? "mine" : "")}
              >
                {m.type === "audio" ? (
                  <SecureMedia
                    path={path + "/message-audio/" + m.id}
                    kind="audio"
                  />
                ) : (
                  <span>{m.text}</span>
                )}
                <small>
                  {new Date(m.at).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </div>
            ))}
          </div>
          {data.typing && <p>{data.profile.name} écrit…</p>}
          {data.lastRead && <small>Lecture synchronisée</small>}
          <form
            className="pilot-actions"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim())
                void run(async () => {
                  await request(path + "/messages", "POST", { text });
                  setText("");
                });
            }}
          >
            <input
              aria-label="Ton message"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (Date.now() - lastTyping.current > 2000) {
                  lastTyping.current = Date.now();
                  void request(path + "/typing", "POST").catch(() => {});
                }
              }}
            />
            <button
              className="pilot-primary"
              disabled={busy || !text.trim()}
              aria-label="Envoyer"
            >
              <Send />
            </button>
          </form>
          <button onClick={() => setVoice((v) => !v)}>
            {voice ? "Fermer le micro" : "Envoyer un vocal"}
          </button>
          {voice && (
            <>
              <VoiceRecorder
                value={record}
                onChange={setRecord}
                disabled={busy}
              />
              <button
                disabled={!record || busy}
                onClick={() =>
                  void run(async () => {
                    if (record)
                      await request(path + "/messages", "POST", record.blob);
                    setRecord(null);
                    setVoice(false);
                  })
                }
              >
                Envoyer mon vocal
              </button>
            </>
          )}
          <details>
            <summary>
              <ShieldCheck size={17} /> Sécurité
            </summary>
            <button
              onClick={() =>
                void run(async () => {
                  await request(path + "/block", "POST");
                  back();
                })
              }
            >
              Bloquer ce profil
            </button>
            <button
              onClick={() =>
                void run(async () => {
                  await request(path + "/close", "POST");
                  back();
                })
              }
            >
              Supprimer la connexion
            </button>
            <label>
              Motif du signalement
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button
              disabled={!reason.trim() || busy}
              onClick={() =>
                void run(async () => {
                  await request(path + "/report", "POST", { reason });
                  setReason("");
                  setStatus("Signalement enregistré.");
                })
              }
            >
              Signaler
            </button>
          </details>
          <p role="status">{status}</p>
        </section>
      )}
    </>
  );
}
