import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type { User } from "firebase/auth";
import {
  AudioLines,
  Heart,
  MessageCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { pilotAuth } from "./firebase";
import { request } from "./api";
import type { Me, Match } from "./api";
import { Account } from "./Account";
import { Discover } from "./Discover";
import { Chat } from "./Chat";
import { Profile } from "./Profile";
import { CallPanel } from "./CallPanel";
import type { CallTarget } from "./CallPanel";
import { incomingCall } from "./callApi";
import type { IncomingCall } from "./callApi";
import "../screens/MeetVoiceV5.css";
import "./pilot.css";
export default function PilotApp() {
  const [user, setUser] = useState<User | null>(null),
    [checked, setChecked] = useState(false),
    [verified, setVerified] = useState(false),
    [me, setMe] = useState<Me | null>(null),
    [ready, setReady] = useState(false),
    [tab, setTab] = useState("discover"),
    [other, setOther] = useState(""),
    [matches, setMatches] = useState<Match[]>([]),
    [status, setStatus] = useState(""),
    [confirm, setConfirm] = useState(false),
    [revision, setRevision] = useState(0),
    [callTarget, setCallTarget] = useState<CallTarget | null>(null),
    [incoming, setIncoming] = useState<IncomingCall | null>(null);
  useEffect(
    () =>
      onAuthStateChanged(pilotAuth, (u) => {
        setUser(u);
        setVerified(!!u?.emailVerified);
        setChecked(true);
        setMe(null);
        setReady(false);
        setOther("");
        setMatches([]);
        setCallTarget(null);
        setIncoming(null);
        setRevision((n) => n + 1);
      }),
    [],
  );
  const refresh = async () => {
    try {
      const result = await request<{ profile: Me | null }>("/me");
      setMe(result.profile);
      setReady(true);
      setStatus("");
    } catch (e) {
      setStatus((e as Error).message);
    }
  };
  useEffect(() => {
    if (user && verified) void refresh();
  }, [user, verified, revision]);
  useEffect(() => {
    if (!me?.ready || tab !== "matches" || other) return;
    let active = true;
    const get = () =>
      void request<{ matches: Match[] }>("/matches")
        .then((x) => {
          if (active) setMatches(x.matches);
        })
        .catch((e) => {
          if (active) {
            setStatus(e.message);
            setMatches([]);
          }
        });
    get();
    const t = setInterval(get, 2500);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [me?.ready, tab, other]);
  useEffect(() => {
    if (!me?.ready || !user || callTarget) return;
    let mounted = true,
      pending = false;
    const check = async () => {
      if (pending) return;
      pending = true;
      try {
        const result = await incomingCall();
        if (mounted) setIncoming(result.call);
      } catch {
        if (mounted) setIncoming(null);
      } finally {
        pending = false;
      }
    };
    void check();
    const timer = setInterval(() => void check(), 2500);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [me?.ready, user, callTarget]);
  const nav = (next: string) => {
    setOther("");
    setStatus("");
    setTab(next);
  };
  return (
    <main className="v5-root pilot-root">
      <div className="v5-shell">
        <header className="v5-header">
          <div className="v5-brand">
            <div className="v5-mark">
              <AudioLines />
            </div>
            <div>
              <strong>
                Meet<span>Voice</span>
              </strong>
              <small>ÉCOUTE. RESSENS. DÉCOUVRE.</small>
            </div>
          </div>
          <span className="v5-demo-badge">PILOTE LOCAL</span>
        </header>
        <aside className="pilot-notice">
          Environnement réel à plusieurs comptes, isolé dans les émulateurs.
          Aucune inscription publique, aucun profil fictif.
        </aside>
        {incoming && !callTarget && user && me?.ready && (
          <button
            className="pilot-incoming"
            onClick={() => {
              setCallTarget({
                other: incoming.other,
                name: incoming.name,
                incoming: incoming.to === user.uid,
              });
              setIncoming(null);
            }}
          >
            <AudioLines />
            <span>
              <strong>{incoming.name}</strong>
              <small>
                {incoming.status === "ringing" && incoming.to === user.uid
                  ? "Appel vocal entrant"
                  : "Appel en cours"}
              </small>
            </span>
            <b>Ouvrir</b>
          </button>
        )}
        {!checked ? (
          <p>Chargement…</p>
        ) : !user || !verified ? (
          <Account
            user={user}
            refresh={() => {
              setVerified(!!pilotAuth.currentUser?.emailVerified);
              setRevision((n) => n + 1);
            }}
          />
        ) : !ready ? (
          <p role="status">{status || "Synchronisation…"}</p>
        ) : !me?.ready || tab === "profile" ? (
          <>
            <Profile key={user.uid} uid={user.uid} me={me} refresh={refresh} />
            <section className="pilot-card">
              <button onClick={() => void signOut(pilotAuth)}>
                Déconnexion
              </button>
              <button onClick={() => setConfirm((v) => !v)}>
                Supprimer mon compte
              </button>
              {confirm && (
                <>
                  <p>
                    Cette action efface ton compte et ses contenus du pilote.
                  </p>
                  <button
                    disabled={!confirm}
                    onClick={() =>
                      void request("/me", "DELETE")
                        .then(() => signOut(pilotAuth))
                        .catch((e) => setStatus(e.message))
                    }
                  >
                    Confirmer la suppression
                  </button>
                </>
              )}
            </section>
          </>
        ) : other ? (
          <Chat
            key={"chat:" + other}
            uid={user.uid}
            other={other}
            back={() => setOther("")}
            onCall={(name) => setCallTarget({ other, name })}
          />
        ) : tab === "discover" ? (
          <Discover onMatch={() => nav("matches")} />
        ) : tab === "matches" ? (
          <section className="pilot-card">
            <h1>Vos connexions</h1>
            {matches.length === 0 && (
              <p>Les matchs réciproques apparaissent ici.</p>
            )}
            {matches.map((m) => (
              <button key={m.profile.id} onClick={() => setOther(m.profile.id)}>
                <Heart /> {m.profile.name}{" "}
                <small>{m.lastMessage || "Commencer à échanger"}</small>
              </button>
            ))}
          </section>
        ) : (
          <section className="pilot-card">
            <h1>Blind Call</h1>
            <p>
              Les appels privés sont disponibles depuis tes connexions. Les
              rendez-vous Blind Call entre nouveaux profils restent à
              développer.
            </p>
            <button onClick={() => nav("matches")}>
              Retour aux connexions
            </button>
          </section>
        )}
        {status && <p role="alert">{status}</p>}
        {callTarget && user && me?.ready && (
          <CallPanel
            key={"call:" + callTarget.other}
            uid={user.uid}
            target={callTarget}
            close={() => setCallTarget(null)}
          />
        )}
        {me?.ready && (
          <nav className="pilot-nav">
            {[
              { id: "discover", label: "Découvrir", I: Sparkles },
              { id: "matches", label: "Connexions", I: Heart },
              { id: "blind", label: "Blind Call", I: AudioLines },
              { id: "messages", label: "Messages", I: MessageCircle },
              { id: "profile", label: "Profil", I: UserRound },
            ].map(({ id, label, I }) => (
              <button
                key={id}
                onClick={() => nav(id === "messages" ? "matches" : id)}
              >
                <I />
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </main>
  );
}
