import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
  ShieldCheck,
  X,
} from "lucide-react";
import { callCommand, callRead } from "./callApi";
import type { CallState } from "./callApi";
import { PeerAudio } from "./peerAudio";
import { request, personPath } from "./api";
export type CallTarget = { other: string; name: string; incoming?: boolean };
const format = (s: number) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, "0") +
  ":" +
  Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
const reasons: Record<string, string> = {
  declined: "Appel refusé.",
  no_answer: "Pas de réponse.",
  timeout: "Connexion interrompue.",
  ended: "Appel terminé.",
  blocked: "Connexion fermée.",
  deleted: "Compte indisponible.",
};
export function CallPanel({
  uid,
  target,
  close,
}: {
  uid: string;
  target: CallTarget;
  close: () => void;
}) {
  const [call, setCall] = useState<CallState | null>(null),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [muted, setMuted] = useState(false),
    [silent, setSilent] = useState(false),
    [connected, setConnected] = useState(false),
    [bytes, setBytes] = useState(0),
    [safety, setSafety] = useState(false),
    [reason, setReason] = useState("");
  const stream = useRef<MediaStream | null>(null),
    peer = useRef<PeerAudio | null>(null),
    current = useRef<CallState | null>(null),
    audio = useRef<HTMLAudioElement | null>(null),
    alive = useRef(true),
    operation = useRef(false),
    polling = useRef(false),
    failed = useRef(0),
    lastBeat = useRef(0),
    lastBytes = useRef(0),
    lastMedia = useRef(0),
    negotiated = useRef(""),
    epoch = useRef(0);
  const other = target.other;
  function release() {
    peer.current?.close();
    peer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audio.current) audio.current.srcObject = null;
  }
  function apply(next: CallState | null) {
    current.current = next;
    if (alive.current) {
      setCall(next);
      setLoaded(true);
      if (next?.status === "ended") {
        release();
        setConnected(false);
      }
    }
  }
  async function microphone() {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.RTCPeerConnection)
      throw new Error(
        "Microphone ou appels non disponibles dans ce navigateur.",
      );
    const fresh = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    if (!alive.current) {
      fresh.getTracks().forEach((t) => t.stop());
      throw new Error("Appel fermé.");
    }
    stream.current = fresh;
  }
  async function buildPeer() {
    if (peer.current) return peer.current;
    if (!stream.current)
      throw new Error("Autorise le microphone pour rejoindre l’appel.");
    const p = new PeerAudio(stream.current);
    peer.current = p;
    if (audio.current) {
      audio.current.srcObject = p.remote;
      void audio.current.play().catch(() => {});
    }
    p.pc.addEventListener("track", () => {
      if (audio.current) void audio.current.play().catch(() => {});
    });
    p.pc.addEventListener("connectionstatechange", () => {
      if (alive.current) setConnected(p.connected);
    });
    return p;
  }
  async function perform(action: string, body: Record<string, unknown> = {}) {
    if (operation.current) return;
    operation.current = true;
    epoch.current++;
    setBusy(true);
    setError("");
    try {
      if (action === "start" || action === "accept") {
        // Microphone is requested only after the user explicitly initiates or accepts.
        await microphone();
      }
      const previous = current.current;
      if (action !== "start" && !previous)
        throw new Error("Appel indisponible.");
      const next = await callCommand(other, action, {
        ...body,
        ...(previous ? { id: previous.id } : {}),
      });
      if (!alive.current) {
        if (next.status !== "ended")
          void callCommand(other, "end", { id: next.id }).catch(() => {});
        return;
      }
      if (action === "start" || action === "accept") {
        negotiated.current = "";
        lastBeat.current = 0;
        lastBytes.current = 0;
        lastMedia.current = 0;
        setBytes(0);
        setMuted(false);
        setSilent(false);
      }
      apply(next);
    } catch (e) {
      if (alive.current) {
        setError((e as Error).message);
        if (action === "start" || action === "accept") release();
      }
    } finally {
      operation.current = false;
      if (alive.current) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    let active = true;
    const poll = async () => {
      if (!active || operation.current || polling.current) return;
      polling.current = true;
      const version = epoch.current;
      try {
        let next = await callRead(other);
        if (!active || operation.current || version !== epoch.current) return;
        // A closed/blocked or replaced relation can never retain an old microphone.
        if (
          current.current &&
          next?.id !== current.current.id &&
          current.current.status !== "ended"
        ) {
          release();
          setConnected(false);
        }
        apply(next);
        if (!next || next.status === "ended" || next.status === "ringing") {
          failed.current = 0;
          return;
        }
        if (!stream.current) {
          // A reload cannot silently re-enable a microphone. Offer an explicit hang-up.
          setError(
            "Appel ouvert sur un autre écran ou micro déjà fermé. Raccroche avant de recommencer.",
          );
          failed.current = 0;
          return;
        }
        const p = await buildPeer();
        if (
          uid === next.from &&
          !next.offerStored &&
          negotiated.current !== "offer"
        ) {
          const offer = await p.offer();
          if (!active || version !== epoch.current) return;
          negotiated.current = "offer";
          next = await callCommand(other, "offer", {
            id: next.id,
            description: offer,
          });
          apply(next);
        } else if (
          uid === next.to &&
          next.offer &&
          !next.answerStored &&
          negotiated.current !== "answer"
        ) {
          const answer = await p.answer(next.offer);
          if (!active || version !== epoch.current) return;
          negotiated.current = "answer";
          next = await callCommand(other, "answer", {
            id: next.id,
            description: answer,
          });
          apply(next);
        } else if (
          uid === next.from &&
          next.answer &&
          !p.pc.remoteDescription
        ) {
          await p.receiveAnswer(next.answer);
        }
        const incoming = await p.inboundBytes();
        if (!active || version !== epoch.current) return;
        setBytes(incoming);
        setConnected(p.connected);
        if (incoming > lastBytes.current) {
          lastBytes.current = incoming;
          lastMedia.current = Date.now();
        }
        // Client attests to actual incoming audio packets, server only credits reciprocal
        // fresh heartbeats on its own clock. A malicious client can still forge an attestation.
        if (next.answerStored && Date.now() - lastBeat.current >= 2000) {
          lastBeat.current = Date.now();
          const receiving =
            p.connected &&
            incoming > 0 &&
            Date.now() - lastMedia.current < 5000;
          next = await callCommand(other, "heartbeat", {
            id: next.id,
            connected: receiving,
          });
          if (active) apply(next);
        }
        if (p.pc.connectionState === "failed") {
          setError("La connexion audio n’a pas abouti. Raccroche et réessaie.");
          const ended = await callCommand(other, "end", { id: next.id });
          if (active) apply(ended);
        }
        failed.current = 0;
      } catch (e) {
        if (!active) return;
        failed.current++;
        const status = (e as Error & { status?: number }).status;
        if (status === 403 || status === 401 || failed.current >= 2) {
          release();
          setConnected(false);
          setError(
            status === 403
              ? "Connexion fermée."
              : "Appel interrompu. Réessaie.",
          );
          if (current.current && current.current.status !== "ended") {
            const old = current.current;
            void callCommand(other, "end", { id: old.id }).catch(() => {});
            apply({ ...old, status: "ended", reason: "timeout" });
          }
        } else {
          setError((e as Error).message);
        }
        setLoaded(true);
      } finally {
        polling.current = false;
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 1000);
    return () => {
      active = false;
      alive.current = false;
      clearInterval(timer);
      const old = current.current;
      if (old && old.status !== "ended")
        void callCommand(other, "end", { id: old.id }).catch(() => {});
      release();
    };
    // The dialog is mounted for one fixed pair and identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [other, uid]);
  const dismiss = async () => {
    if (current.current && current.current.status !== "ended")
      await perform("end");
    release();
    close();
  };
  const ringing = call?.status === "ringing",
    isRecipient = call?.to === uid;
  const running = call?.status === "connecting" || call?.status === "active";
  return (
    <div
      className="pilot-call-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Appel vocal"
    >
      <section className="pilot-call-card">
        <button
          className="pilot-call-close"
          aria-label="Fermer l’appel"
          type="button"
          onClick={() => void dismiss()}
          disabled={busy}
        >
          <X />
        </button>
        <small className="pilot-call-kicker">MEETVOICE · APPEL PRIVÉ</small>
        <div className={"pilot-call-orb " + (connected ? "connected" : "")}>
          <AudioLines size={46} />
        </div>
        <h1>{target.name}</h1>
        <p className="pilot-call-status" role="status">
          {!loaded
            ? "Synchronisation…"
            : !call
              ? "Une voix, une rencontre."
              : ringing
                ? isRecipient
                  ? "Appel entrant"
                  : "En attente de réponse…"
                : running
                  ? connected
                    ? "Audio connecté"
                    : "Connexion audio…"
                  : reasons[call.reason] || "Appel terminé."}
        </p>
        <div className="pilot-call-clock" aria-label="Durée validée">
          {format(call?.creditedSeconds || 0)}
        </div>
        <p className="pilot-call-sub">
          Temps réciproque comptabilisé par le serveur
        </p>
        <audio
          ref={audio}
          autoPlay
          playsInline
          aria-label="Audio distant"
          data-received-bytes={bytes}
        />
        {running && (
          <div className="pilot-call-controls">
            <button
              aria-label={
                muted ? "Réactiver le microphone" : "Couper le microphone"
              }
              onClick={() => {
                peer.current?.mute(!muted);
                setMuted(!muted);
              }}
            >
              {muted ? <MicOff /> : <Mic />}
              <small>{muted ? "Micro coupé" : "Micro"}</small>
            </button>
            <button
              aria-label={silent ? "Réactiver le son" : "Couper le son"}
              onClick={() => {
                if (audio.current) {
                  audio.current.muted = !silent;
                  if (silent) void audio.current.play().catch(() => {});
                }
                setSilent(!silent);
              }}
            >
              {silent ? <VolumeX /> : <Volume2 />}
              <small>Son</small>
            </button>
            <button
              className="hangup"
              aria-label="Raccrocher"
              disabled={busy}
              onClick={() => void perform("end")}
            >
              <PhoneOff />
              <small>Raccrocher</small>
            </button>
          </div>
        )}
        {loaded && !call && (
          <button
            className="pilot-call-primary"
            disabled={busy}
            onClick={() => void perform("start")}
          >
            <Phone /> Appeler
          </button>
        )}
        {ringing && isRecipient && (
          <div className="pilot-call-actions">
            <button
              className="pilot-call-primary"
              disabled={busy}
              onClick={() => void perform("accept")}
            >
              <Phone /> Accepter
            </button>
            <button
              className="pilot-call-decline"
              disabled={busy}
              onClick={() => void perform("decline")}
            >
              <PhoneOff /> Refuser
            </button>
          </div>
        )}
        {ringing && !isRecipient && (
          <button
            className="pilot-call-decline"
            disabled={busy}
            onClick={() => void perform("end")}
          >
            <PhoneOff /> Annuler
          </button>
        )}
        {call?.status === "ended" && (
          <>
            <button
              className="pilot-call-primary"
              onClick={() => void dismiss()}
            >
              Retour à la conversation
            </button>
            <button
              className="pilot-call-enable"
              disabled={busy}
              onClick={() => void perform("start")}
            >
              Rappeler
            </button>
          </>
        )}
        {running && (
          <button
            className="pilot-call-enable"
            onClick={() =>
              void audio.current
                ?.play()
                .catch(() =>
                  setError("Le navigateur a bloqué le son. Réessaie."),
                )
            }
          >
            Activer l’écoute
          </button>
        )}
        {error && (
          <p role="alert" className="pilot-call-error">
            {error}
          </p>
        )}
        <button
          className="pilot-call-enable"
          onClick={() => setSafety((v) => !v)}
        >
          <ShieldCheck size={16} /> Sécurité
        </button>
        {safety && (
          <div className="pilot-call-safety">
            <button
              onClick={() => {
                void request(personPath(other) + "/block", "POST")
                  .then(() => {
                    release();
                    close();
                  })
                  .catch((e) => setError(e.message));
              }}
            >
              Bloquer et raccrocher
            </button>
            <label>
              Motif du signalement
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button
              disabled={!reason.trim()}
              onClick={() =>
                void request(personPath(other) + "/report", "POST", { reason })
                  .then(() => {
                    setReason("");
                    setError("Signalement enregistré.");
                  })
                  .catch((e) => setError(e.message))
              }
            >
              Signaler
            </button>
          </div>
        )}
        <small className="pilot-call-sub">
          Audio direct local, aucun enregistrement. Aucun numéro partagé.
        </small>
      </section>
    </div>
  );
}
