import { useEffect, useRef, useState } from "react";
import { Mic, Square, RotateCcw } from "lucide-react";
import { T } from "../../tokens";
import { Glass } from "./Glass";
import { VoiceWave } from "./VoiceWave";

export type VoiceRecording = { blob: Blob; seconds: number };
type Props = { value: VoiceRecording | null; onChange: (value: VoiceRecording | null) => void; disabled?: boolean };
const MAX_SECONDS = 30;

export function VoiceRecorder({ value, onChange, disabled }: Props) {
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadline = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(true);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  function release() {
    if (timer.current !== null) clearInterval(timer.current);
    if (deadline.current !== null) clearTimeout(deadline.current);
    timer.current = deadline.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const rec = recorder.current;
      if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); }
      release();
    };
  }, []);
  useEffect(() => {
    if (!value) { setUrl(""); return; }
    const next = URL.createObjectURL(value.blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [value]);

  const stop = () => {
    const rec = recorder.current;
    if (rec?.state === "recording") rec.stop();
  };

  const start = async () => {
    if (starting || recording || disabled) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Le micro n’est pas disponible ici. Ouvrez l’application dans Safari ou Chrome avec une connexion HTTPS.");
      return;
    }
    setError(""); setStarting(true);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) { media.getTracks().forEach(t => t.stop()); return; }
      stream.current = media;
      const format = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
      const rec = format ? new MediaRecorder(media, { mimeType: format }) : new MediaRecorder(media);
      recorder.current = rec;
      const chunks: Blob[] = [];
      const started = performance.now();
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = () => {
        if (rec.state !== "inactive") { rec.onstop = null; rec.stop(); }
        release();
        if (active.current) { setRecording(false); setError("L’enregistrement a échoué. Réessayez."); }
      };
      rec.onstop = () => {
        const length = Math.min(MAX_SECONDS, Math.round((performance.now() - started) / 1000));
        const blob = new Blob(chunks, { type: rec.mimeType || chunks[0]?.type || "audio/webm" });
        release();
        if (!active.current) return;
        setRecording(false);
        if (!blob.size || length < 1) { setError("Parlez au moins une seconde avant d’arrêter."); return; }
        onChange({ blob, seconds: length });
      };
      rec.start();
      onChange(null); setSeconds(0); setRecording(true);
      timer.current = setInterval(() => setSeconds(Math.min(MAX_SECONDS, Math.floor((performance.now() - started) / 1000))), 250);
      deadline.current = setTimeout(stop, MAX_SECONDS * 1000);
    } catch (e) {
      release();
      if (active.current) {
        setRecording(false);
        setError(e instanceof DOMException && e.name === "NotAllowedError" ? "Autorisez le microphone dans les réglages du navigateur, puis réessayez." : "Impossible d’utiliser le microphone. Réessayez.");
      }
    } finally { if (active.current) setStarting(false); }
  };

  return (
    <Glass style={{ padding: 24, width: "100%", textAlign: "center" }}>
      <p style={{ fontSize: 14, color: T.txM, marginBottom: 18, lineHeight: 1.6 }}>
        Présentez-vous : votre prénom, vos passions et ce que vous recherchez. Maximum 30 secondes.
      </p>
      <VoiceWave playing={recording} color={recording ? T.rose : T.ac} />
      <button type="button" aria-label={recording ? "Arrêter l'enregistrement" : "Enregistrer ma voix"} onClick={recording ? stop : start}
        disabled={disabled || starting}
        style={{ width: 76, height: 76, borderRadius: "50%", border: "none", background: recording ? T.rose : `linear-gradient(135deg,${T.ac},${T.acD})`, color: "#fff", cursor: "pointer", display: "grid", placeItems: "center", margin: "18px auto 0", boxShadow: `0 4px 28px ${T.acGlow}` }}>
        {recording ? <Square size={29} fill="currentColor" /> : <Mic size={34} />}
      </button>
      <p role="status" style={{ fontSize: 13, color: T.txM, marginTop: 12 }}>
        {starting ? "Autorisation du micro…" : recording ? `Enregistrement… ${seconds}s / 30s` : value ? `Voix enregistrée · ${value.seconds}s` : "Touchez pour enregistrer"}
      </p>
      {value && url && !recording && <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
        <audio controls playsInline src={url} style={{ width: "100%" }} aria-label="Réécouter ma présentation" />
        <button type="button" onClick={() => { onChange(null); setSeconds(0); setError(""); }} disabled={disabled}
          style={{ background: "transparent", color: T.txM, border: "none", display: "flex", alignItems: "center", gap: 8, justifyContent: "center", cursor: "pointer", minHeight: 40 }}><RotateCcw size={15} /> Recommencer</button>
      </div>}
      {error && <p role="alert" style={{ color: "#FDA4AF", fontSize: 13, marginTop: 12 }}>{error}</p>}
    </Glass>
  );
}
