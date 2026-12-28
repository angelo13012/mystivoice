import { useEffect, useState } from "react";
import { AudioLines, ArrowRight, Heart, Lock, Mic, Play, Pause, ShieldCheck } from "lucide-react";
import { VoiceRecorder } from "../components/ui/VoiceRecorder";
import type { VoiceRecording } from "../components/ui/VoiceRecorder";
import { VoiceWave } from "../components/ui/VoiceWave";
import { useVoicePlayback } from "../hooks/useVoicePlayback";
import { T } from "../tokens";

export default function VoiceDemo() {
  const [recording, setRecording] = useState<VoiceRecording | null>(null);
  const [tab, setTab] = useState<"record" | "discover">("record");
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!recording) { setSrc(""); return; }
    const url = URL.createObjectURL(recording.blob);
    setSrc(url); return () => URL.revokeObjectURL(url);
  }, [recording]);
  const voice = useVoicePlayback(src);
  const button = { background: "linear-gradient(135deg,#a78bfa,#7c3aed)", color: "white", padding: "14px 18px", borderRadius: 16, border: 0, fontWeight: 750, minHeight: 48, display: "flex", justifyContent: "center", alignItems: "center", gap: 8, cursor: "pointer", width: "100%" } as const;

  return <main style={{ background: "radial-gradient(ellipse at 70% 0%, #38215b 0%, #141024 33%, #0a0a13 78%)", minHeight: "100dvh", color: "#f8f6ff", fontFamily: "system-ui,sans-serif", padding: "22px 18px 38px" }}>
    <div style={{ maxWidth: 450, margin: "0 auto" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ background: "linear-gradient(135deg,#ab91ff,#773be8)", width: 43, height: 43, borderRadius: 14, display: "grid", placeItems: "center" }}><AudioLines size={25} /></div>
          <div><strong style={{ fontSize: 23, letterSpacing: "-1px" }}>MeetVoice<span style={{ color: "#c5a6ff" }}>.</span></strong><div style={{ fontSize: 11, color: "#bdb5d2" }}>La voix avant le visage</div></div>
        </div>
        <span style={{ border: "1px solid #6c5494", background: "#2c1f46", borderRadius: 99, padding: "7px 10px", fontSize: 10, fontWeight: 800, letterSpacing: 0.6 }}>APERÇU 01</span>
      </header>
      <p style={{ color: "#c5a6ff", fontSize: 12, fontWeight: 750, letterSpacing: 2, marginBottom: 8 }}>L’EXPÉRIENCE VOCALE</p>
      <h1 style={{ fontSize: "clamp(29px, 8vw, 40px)", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-1.9px", marginBottom: 16 }}>Une voix.<br />Une vraie rencontre.</h1>
      <p style={{ color: "#c5bdd7", fontSize: 15, lineHeight: 1.6, marginBottom: 23 }}>Testez l'enregistrement et la découverte sans créer de compte. Votre voix reste sur cet appareil.</p>
      <div style={{ display: "flex", padding: 5, gap: 6, background: "#1d172b", border: "1px solid #362749", borderRadius: 16, marginBottom: 18 }}>
        <button type="button" onClick={() => { voice.stop(); setTab("record"); }} style={{ flex: 1, background: tab === "record" ? "#413064" : "transparent", color: tab === "record" ? "#fff" : "#bcb2cd", border: 0, padding: "12px 4px", borderRadius: 12, fontWeight: 700 }}>Ma voix</button>
        <button type="button" onClick={() => setTab("discover")} style={{ flex: 1, background: tab === "discover" ? "#413064" : "transparent", color: tab === "discover" ? "#fff" : "#bcb2cd", border: 0, padding: "12px 4px", borderRadius: 12, fontWeight: 700 }}>Découvrir</button>
      </div>
      {tab === "record" ? <section style={{ display: "grid", gap: 16 }}>
        <VoiceRecorder value={recording} onChange={setRecording} />
        <button type="button" disabled={!recording} onClick={() => setTab("discover")} style={{ ...button, opacity: recording ? 1 : .45 }}>Voir ma carte test <ArrowRight size={18}/></button>
      </section> : <section style={{ border: "1px solid #4a3864", borderRadius: 26, padding: 24, background: "linear-gradient(150deg,#241a36,#171320)", display: "grid", gap: 17 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ fontSize: 11, color: "#c5a6ff", fontWeight: 700 }}>PROFIL FICTIF • TEST</span><Lock size={19} color="#c5a6ff" /></div>
        <div style={{ height: 136, display: "grid", placeItems: "center", background: "radial-gradient(circle,#513675,#221631 68%)", borderRadius: 18 }}><div style={{ width: 84, height: 84, borderRadius: "50%", background: "linear-gradient(135deg,#c084fc,#6d28d9)", display: "grid", placeItems: "center", boxShadow: "0 0 42px #9b64fb77" }}><Mic size={36}/></div></div>
        <div><h2 style={{ margin: 0,fontSize: 25, letterSpacing: "-.8px" }}>Alex, 25 ans</h2><p style={{ color: "#bcb2cd", fontSize: 13, marginTop: 6 }}>Carte de démonstration • Aucun vrai profil</p></div>
        <audio ref={voice.audio} src={src || undefined} onPlay={voice.onPlay} onPause={voice.onPause} onEnded={voice.onPause} onError={voice.onError} playsInline preload="none" />
        <VoiceWave playing={voice.playing} color="#c5a6ff"/>
        <button type="button" disabled={!recording} onClick={voice.toggle} style={{ ...button, opacity: recording ? 1 : .5 }}>{voice.playing ? <Pause size={18}/> : <Play size={18}/>} {voice.playing ? "Mettre en pause" : "Écouter mon enregistrement test"}</button>
        <p role="status" style={{ fontSize: 12, color: "#c5bdd7", textAlign: "center" }}>{voice.error || (recording ? "C'est votre enregistrement local qui est utilisé." : "Enregistrez d'abord votre voix dans l'onglet Ma voix.")}</p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", color: "#c5a6ff", fontSize: 13 }}><Heart size={16}/> La photo reste masquée avant le match.</div>
      </section>}
      <aside style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 20, color: T.txM, fontSize: 12, lineHeight: 1.5 }}><ShieldCheck size={18} color="#a78bfa" style={{ flexShrink: 0 }}/> Test privé : aucune donnée envoyée à Firebase. La présentation disparaît au rechargement.</aside>
    </div>
  </main>;
}
