import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AudioLines, ArrowRight, Check, ChevronRight, Crown, Heart, Lock, MapPin, MessageCircle, Mic, Play, Pause, ShieldCheck, Sparkles, X } from "lucide-react";
import { VoiceRecorder } from "../components/ui/VoiceRecorder";
import type { VoiceRecording } from "../components/ui/VoiceRecorder";
import { useVoicePlayback } from "../hooks/useVoicePlayback";
import "./VoiceDemo.css";

type View = "discover" | "voice" | "matches" | "premium";
const nav = [{id:"discover",label:"Découvrir",Icon:Sparkles},{id:"voice",label:"Ma voix",Icon:Mic},{id:"matches",label:"Matchs",Icon:MessageCircle},{id:"premium",label:"Premium",Icon:Crown}] as const;
const benefits = [
  ["Première photo dès le match", "Avec l’accord de la personne, plus besoin d’attendre 20 messages."],
  ["Défloutage accéléré", "Les autres photos se révèlent plus vite au fil des échanges."],
  ["Qui vous a aimé", "Découvrez les likes reçus et faites le premier pas."],
  ["Filtres avancés", "Affinez les rencontres qui correspondent à vos envies."],
];
export default function VoiceDemo() {
  const [rec, setRec] = useState<VoiceRecording | null>(null);
  const [view,setView] = useState<View>("discover");
  const [src,setSrc] = useState("");
  const [matched,setMatched] = useState(false);
  const [premium,setPremium] = useState(false);
  const [consent,setConsent] = useState(true);
  const [count,setCount] = useState(0);
  const [toast,setToast] = useState("");
  const urlRef = useRef("");
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  const changeRecording = (value: VoiceRecording | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = value ? URL.createObjectURL(value.blob) : "";
    urlRef.current = url; setSrc(url); setRec(value);
  };
  const { registerAudio, playing, error, toggle, stop, onPlay, onPause, onError } = useVoicePlayback(src);
  const switchView = (n:View) => { stop(); setView(n); setToast(""); window.scrollTo({top:0}); };
  const reveal = matched && consent && (premium || count>=20);
  const blurred = matched;
  const pulse = [12,22,32,15,37,44,22,50,29,39,14,26,46,19,30,12,42,27,17,34,11];
  return <main className="mv-root">
    <div className="mv-shell">
      <header className="mv-top"><div className="mv-brand"><span className="mv-logo"><AudioLines size={25}/></span><div><strong>meetvoice<span>.</span></strong><small>La voix avant le visage</small></div></div><span className="mv-test"><span/> APERÇU 02</span></header>
      <AnimatePresence mode="wait">
        <motion.section key={view} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.18}} className="mv-page">
          {view==="discover" && <>
            <div className="mv-kicker"><span className="mv-dot"/> BIENVENUE DANS UNE AUTRE FAÇON DE RENCONTRER</div>
            <h1>Écoute.<br/><em>Ressens.</em> Rencontre.</h1>
            <p className="mv-intro">Oublie les apparences, le temps d’une voix.</p>
            <div className="mv-card mv-discovery">
              <div className="mv-cardhead"><span className="mv-pill"><span className="mv-dot"/> PROFIL FICTIF</span><span className="mv-pill"><Lock size={13}/> Photo privée</span></div>
              <div className="mv-voice-orb"><div className="mv-ring ring1"/><div className="mv-ring ring2"/><div className="mv-orb-inner"><AudioLines size={54} strokeWidth={1.5}/></div></div>
              <div className="mv-person"><h2>Lina, 26 ans</h2><p><MapPin size={14}/> Marseille · Relation sérieuse</p></div>
              <div className="mv-tags"><span>Voyage</span><span>Musique</span><span>Cuisine</span></div>
              <p className="mv-quote">« J’aime les conversations qui font oublier l’heure. »</p>
              <audio ref={registerAudio} src={src||undefined} onPlay={onPlay} onPause={onPause} onEnded={onPause} onError={onError} playsInline preload="none"/>
              <div className="mv-player"><button className="mv-play" aria-label={playing?"Mettre en pause":"Écouter la présentation"} onClick={()=>rec?void toggle():switchView("voice")}>{playing?<Pause size={21}/>:<Play size={21} fill="currentColor"/>}</button><div className={"mv-bars "+(playing?"playing":"")}>{pulse.map((h,i)=><i key={i} style={{height:h,animationDelay:`${i*35}ms`}}/>)}</div><span>{rec?`0:${String(rec.seconds).padStart(2,"0")}`:"Démo"}</span></div>
              <p className="mv-caption">{error || (rec?"Écoute votre enregistrement local de test.":"Enregistre ta voix pour tester le lecteur.")}</p>
              <div className="mv-actions"><button className="mv-pass" aria-label="Passer ce profil" onClick={()=>{setToast("Aucun autre profil dans cette démo.");stop()}}><X size={25}/></button><button className="mv-like" onClick={()=>{setMatched(true);setCount(0);switchView("matches")}}><Heart size={20} fill="currentColor"/> Simuler un match</button></div>
            </div>
            {toast&&<p className="mv-caption" role="status">{toast}</p>}
          </>}
          {view==="voice" && <>
            <div className="mv-kicker"><span className="mv-dot"/> LE PREMIER PAS</div><h1>Ta voix,<br/><em>ta personnalité.</em></h1>
            <p className="mv-intro">Présente-toi en 30 secondes. Rien n'est envoyé à la base réelle.</p>
            <VoiceRecorder value={rec} onChange={changeRecording}/>
            <button type="button" className="mv-primary" disabled={!rec} onClick={()=>switchView("discover")}>Tester ma présentation <ArrowRight size={19}/></button>
            <div className="mv-privacy"><ShieldCheck size={18}/><span>Enregistrement local, effacé lors du rechargement. Pas de compte nécessaire.</span></div>
          </>}
          {view==="matches" && <>
            <div className="mv-kicker"><span className="mv-dot"/> VOS RENCONTRES</div><h1>La connexion<br/><em>continue.</em></h1>
            {!matched?<div className="mv-card mv-empty"><Heart size={44}/><h2>Un premier match ?</h2><p>Simule un match dans Découvrir pour tester le défloutage.</p><button className="mv-primary" onClick={()=>switchView("discover")}>Découvrir <ChevronRight size={18}/></button></div>:<>
            <div className="mv-card mv-match">
              <div className="mv-cardhead"><span className="mv-pill"><Heart size={14} fill="currentColor"/> MATCH FICTIF</span>{premium&&<span className="mv-gold-pill"><Crown size={13}/> PREMIUM</span>}</div>
              <div className={"mv-photo "+(reveal?"revealed":"")} aria-label={reveal?"Portrait fictif révélé":"Portrait fictif masqué"}>
                {blurred&&<img src={reveal?"/demo-portrait.webp":"/demo-portrait-blurred.webp"} alt={reveal?"Portrait fictif de Lina":"Portrait volontairement flouté"}/>}
                {!reveal&&<div className="mv-photo-lock"><span><Lock size={24}/></span><strong>{!consent?"Photo toujours privée": "Le mystère reste entier"}</strong><small>{!consent?"La personne n’a pas autorisé le défloutage.": "Découvrez-vous au rythme des échanges."}</small></div>}
                {reveal&&<span className="mv-revealed"><Check size={15}/> Photo révélée avec accord</span>}
              </div>
              <h2>Lina, 26 ans <span className="mv-match-heart">♥</span></h2>
              <div className="mv-progress-label"><span>{reveal?"Première photo débloquée":"Première photo"}</span><b>{premium?"Dès le match":`${count}/20 échanges`}</b></div>
              <div className="mv-progress"><i style={{width:reveal?"100%":`${Math.min(100,count*5)}%`}}/></div>
              {!premium&&<button className="mv-primary mv-gold" onClick={()=>switchView("premium")}><Crown size={19}/> Révéler avec Premium</button>}
              <button className="mv-secondary" onClick={()=>setCount(c=>Math.min(60,c+5))}>+ 5 échanges fictifs</button>
              <label className="mv-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Lina autorise la révélation (simulation)</label>
            </div>
            <div className="mv-privacy"><ShieldCheck size={18}/><span>La photo ne se révèle jamais sans match ni accord. Ce portrait a été généré pour la démonstration.</span></div>
            </>}
          </>}
          {view==="premium" && <>
            <div className="mv-kicker mv-gold-text"><Crown size={14}/> MEETVOICE PREMIUM</div><h1>Le mystère.<br/><em className="mv-gold-text">À ton rythme.</em></h1>
            <p className="mv-intro">Des rencontres plus libres et plus de possibilités, sans changer l’essentiel : la voix.</p>
            <div className="mv-premium">
              <div className="mv-planhead"><div className="mv-crown"><Crown size={31}/></div><span className="mv-gold-pill">L’EXPÉRIENCE COMPLÈTE</span></div>
              <h2>MeetVoice <span>+</span></h2><p>Des avantages pensés pour la connexion.</p>
              <div className="mv-benefits">{benefits.map(([label,desc])=><div key={label}><span><Check size={17}/></span><section><strong>{label}</strong><p>{desc}</p></section></div>)}</div>
              <button className="mv-primary mv-gold" onClick={()=>{setPremium(p=>!p);setToast(premium?"Mode gratuit simulé.":"Premium activé dans cette démo uniquement.")}}><Crown size={20}/>{premium?"Revenir au mode gratuit":"Essayer Premium dans la démo"}</button>
              <p className="mv-caption" role="status">{toast||"Aucun paiement ni abonnement réel."}</p>
            </div>
            <div className="mv-comparison"><div><h3>Gratuit</h3><span>Voix, matchs, discussion</span><b>Photo à 20 échanges*</b></div><div><h3>Premium</h3><span>Tous les avantages</span><b>Photo dès le match*</b></div></div>
            <p className="mv-caption">* Si la personne accepte de révéler sa photo.</p>
            <button className="mv-secondary" onClick={()=>switchView("matches")}>Voir l’effet sur le match <ChevronRight size={17}/></button>
          </>}
        </motion.section>
      </AnimatePresence>
      <footer className="mv-foot"><ShieldCheck size={13}/> Mode démonstration · aucune donnée réelle</footer>
      <nav className="mv-nav" aria-label="Navigation de la démo">
        {nav.map(({id,label,Icon})=><button type="button" key={id} onClick={()=>switchView(id)} className={view===id?"active":""} aria-current={view===id?"page":undefined}><Icon size={22} strokeWidth={view===id?2.45:1.75}/><span>{label}</span>{view===id&&<i/>}</button>)}
      </nav>
    </div>
  </main>;
}
