import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AudioLines, ArrowLeft, ArrowRight, Check, ChevronRight, Crown, Heart, Lock, MapPin, MessageCircle, Mic, Phone, Play, Pause, ShieldCheck, Sparkles, X, RotateCcw } from "lucide-react";
import { VoiceRecorder } from "../components/ui/VoiceRecorder";
import type { VoiceRecording } from "../components/ui/VoiceRecorder";
import { useVoicePlayback } from "../hooks/useVoicePlayback";
import { demoProfiles, audioSrc, revealProgress, photoSrc, threshold } from "./voiceDemoData";
import type { DemoMatch, DemoProfile } from "./voiceDemoData";
import "./VoiceDemo.css";
import { MysteryDate } from "./MysteryDate";

type View = "discover" | "voice" | "matches" | "premium";
const nav = [{id:"discover",label:"Découvrir",Icon:Sparkles},{id:"voice",label:"Ma voix",Icon:Mic},{id:"matches",label:"Matchs",Icon:MessageCircle},{id:"premium",label:"Premium",Icon:Crown}] as const;
const benefits = [
  ["Photo nette à 20 messages", "Le visage se dévoile au fil de votre conversation, au lieu de 50 messages en gratuit."],
  ["Défloutage progressif accéléré", "Regardez la photo devenir plus précise à chaque échange, avec son accord."],
  ["Qui vous a aimé", "Découvrez les likes reçus et faites le premier pas."],
  ["Filtres avancés", "Affinez les rencontres qui correspondent à vos envies."],
];
const pulse = [12,22,32,15,37,44,22,50,29,39,14,26,46,19,30,12,42,27,17,34,11];

export default function VoiceDemo() {
  const [rec, setRec] = useState<VoiceRecording | null>(null);
  const [view,setView] = useState<View>("discover");
  const [index,setIndex] = useState(0);
  const [matches,setMatches] = useState<DemoMatch[]>([]);
  const [activeId,setActiveId] = useState<DemoProfile["id"] | null>(null);
  const [premium,setPremium] = useState(false);
  const [toast,setToast] = useState("");
  const [dateProfile,setDateProfile] = useState<DemoProfile | null>(null);
  const profile = demoProfiles[index];
  const match=matches.find(m=>m.id===activeId) || matches[0];
  const matchProfile=match ? demoProfiles.find(p=>p.id===match.id) : undefined;
  const progress=match ? revealProgress(match.count,premium,match.consent,true):null;
  const { registerAudio, playing, error, toggle, stop, onPlay, onPause, onError } = useVoicePlayback(profile ? audioSrc(profile.id) : undefined);
  const switchView = (n:View) => { stop(); setView(n); setToast(""); window.scrollTo({top:0}); };
  const act = (like:boolean) => {
    if(!profile) return;
    stop();
    if(like){
      setMatches(prev=>prev.some(m=>m.id===profile.id)?prev:[...prev,{id:profile.id,count:0,consent:true}]);
      setActiveId(profile.id);
      setToast(`💜 Match fictif avec ${profile.name} !`);
    } else setToast(`Profil de ${profile.name} passé.`);
    setIndex(i=>Math.min(i+1,demoProfiles.length));
  };
  const updateMatch=(fn:(m:DemoMatch)=>DemoMatch)=>{if(match)setMatches(prev=>prev.map(m=>m.id===match.id?fn(m):m));};
  const openDate=(p:DemoProfile)=>{
    stop();
    setMatches(prev=>prev.some(m=>m.id===p.id)?prev:[...prev,{id:p.id,count:0,consent:true}]);
    setActiveId(p.id);setView("matches");setDateProfile(p);window.scrollTo({top:0});
  };
  if(dateProfile) return <MysteryDate profile={dateProfile} onClose={()=>{setDateProfile(null);setView("matches");setToast("");window.scrollTo({top:0});}}/>;
  return <main className="mv-root">
    <div className="mv-shell">
      <header className="mv-top"><div className="mv-brand"><span className="mv-logo"><AudioLines size={25}/></span><div><strong>meetvoice<span>.</span></strong><small>La voix avant le visage</small></div></div><span className="mv-test"><span/> APERÇU 04</span></header>
      <AnimatePresence mode="wait">
        <motion.section key={view} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.18}} className="mv-page">
          {view==="discover" && <>
            <div className="mv-kicker"><span className="mv-dot"/> BIENVENUE DANS UNE AUTRE FAÇON DE RENCONTRER</div>
            <h1>Écoute.<br/><em>Ressens.</em> Rencontre.</h1>
            <p className="mv-intro">Oublie les apparences, le temps d’une voix.</p>
            <button className="mv-date-promo" onClick={()=>openDate(profile||demoProfiles[0])}><span><Phone size={22}/></span><span><strong>Rendez-vous mystère</strong><small>Trois minutes à deux · Simuler un appel fictif</small></span><ChevronRight size={20}/></button>
            <div className="mv-deck-meta"><span>{profile ? `Profil ${index+1} sur ${demoProfiles.length}`:"Démo terminée"}</span><div className="mv-deck-dots">{demoProfiles.map((p,i)=><i key={p.id} className={index===i?"active":index>i?"done":""}/>)}</div></div>
            <AnimatePresence mode="wait">
              {profile ? <motion.div key={profile.id} className="mv-card mv-discovery" drag="x" dragConstraints={{left:0,right:0}} dragElastic={.82}
                  style={{touchAction:"pan-y"}} whileDrag={{scale:.98}} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0,scale:.98}} transition={{duration:.16}}
                  onDragEnd={(_,info)=>{if(info.offset.x>75||info.velocity.x>650)act(true);else if(info.offset.x<-75||info.velocity.x<-650)act(false);}}>
                  <div className="mv-cardhead"><span className="mv-pill"><span className="mv-dot"/> PROFIL FICTIF</span><span className="mv-pill"><Lock size={13}/> Photo privée</span></div>
                  <div className="mv-voice-orb"><div className="mv-ring ring1"/><div className="mv-ring ring2"/><div className="mv-orb-inner" style={{background:`radial-gradient(circle at 30% 25%,#f1d6ff,${profile.color} 48%,#6230c9 86%)`}}><AudioLines size={54} strokeWidth={1.5}/></div></div>
                  <div className="mv-person"><h2>{profile.name}, {profile.age} ans</h2><p><MapPin size={14}/> {profile.city} · {profile.intention}</p></div>
                  <div className="mv-tags">{profile.tags.map(t=><span key={t}>{t}</span>)}</div>
                  <p className="mv-quote">« {profile.quote} »</p>
                  <audio key={profile.id} ref={registerAudio} src={audioSrc(profile.id)} onPlay={onPlay} onPause={onPause} onEnded={onPause} onError={onError} playsInline preload="metadata"/>
                  <div className="mv-player"><button className="mv-play" aria-label={playing?"Mettre en pause":`Écouter la voix de ${profile.name}`} onPointerDown={e=>e.stopPropagation()} onClick={()=>void toggle()}>{playing?<Pause size={21}/>:<Play size={21} fill="currentColor"/>}</button><div className={"mv-bars "+(playing?"playing":"")}>{pulse.map((h,i)=><i key={i} style={{height:h,animationDelay:`${i*35}ms`}}/>)}</div><span>0:{String(profile.seconds).padStart(2,"0")}</span></div>
                  <p className="mv-caption">{error || "Présentation synthétique propre à ce profil."}</p>
                  <div className="mv-actions"><button className="mv-pass" aria-label="Passer ce profil" onPointerDown={e=>e.stopPropagation()} onClick={()=>act(false)}><X size={25}/></button><button className="mv-like" onPointerDown={e=>e.stopPropagation()} onClick={()=>act(true)}><Heart size={20} fill="currentColor"/> J’aime</button></div>
                  <div className="mv-swipe-hint"><span><ArrowLeft size={14}/> Passer</span><span>Glisse le profil</span><span>J’aime <ArrowRight size={14}/></span></div>
              </motion.div> : <motion.div key="done" className="mv-card mv-empty" initial={{opacity:0}} animate={{opacity:1}}>
                <Sparkles size={42}/><h2>Tu as fait le tour !</h2><p>Retrouve tes matchs de test ou recommence avec les trois profils.</p>
                <button className="mv-primary" onClick={()=>switchView("matches")}>Voir mes matchs <ChevronRight size={18}/></button><button className="mv-secondary" onClick={()=>{setIndex(0);setToast("");}}><RotateCcw size={17}/> Recommencer</button>
              </motion.div>}
            </AnimatePresence>
            {toast&&<div className="mv-toast" role="status">{toast}{matches.length>0&&<button onClick={()=>switchView("matches")}>Voir les matchs <ChevronRight size={14}/></button>}</div>}
          </>}
          {view==="voice" && <>
            <div className="mv-kicker"><span className="mv-dot"/> LE PREMIER PAS</div><h1>Ta voix,<br/><em>ta personnalité.</em></h1>
            <p className="mv-intro">Présente-toi en 30 secondes. Ton enregistrement n’est jamais utilisé pour les profils fictifs.</p>
            <VoiceRecorder value={rec} onChange={setRec}/>
            <button type="button" className="mv-primary" onClick={()=>switchView("discover")}>Retour à la découverte <ArrowRight size={19}/></button>
            <div className="mv-privacy"><ShieldCheck size={18}/><span>Enregistrement local, effacé lors du rechargement. Pas de compte nécessaire.</span></div>
          </>}
          {view==="matches" && <>
            <div className="mv-kicker"><span className="mv-dot"/> VOS RENCONTRES</div><h1>La connexion<br/><em>continue.</em></h1>
            {!match||!matchProfile||!progress?<div className="mv-card mv-empty"><Heart size={44}/><h2>Un premier match ?</h2><p>Glisse un profil vers la droite ou appuie sur J’aime pour tester le défloutage.</p><button className="mv-primary" onClick={()=>switchView("discover")}>Découvrir <ChevronRight size={18}/></button></div>:<>
            <div className="mv-match-list">{matches.map(m=>{const p=demoProfiles.find(x=>x.id===m.id)!;return <button key={m.id} className={m.id===match.id?"selected":""} onClick={()=>setActiveId(m.id)}><Heart size={14}/>{p.name}<small>{m.count} msg</small></button>})}</div>
            <div className="mv-card mv-match">
              <div className="mv-cardhead"><span className="mv-pill"><Heart size={14} fill="currentColor"/> MATCH FICTIF</span>{premium&&<span className="mv-gold-pill"><Crown size={13}/> PREMIUM</span>}</div>
              <div className={"mv-photo "+(progress.revealed?"revealed":"")} aria-label={progress.revealed?"Portrait fictif révélé":`Photo fictive révélée à ${progress.pct} pour cent`}>
                {match.consent&&<img key={match.id+progress.stage} src={photoSrc(match.id,match.count,premium,match.consent,true)} alt={progress.revealed?`Portrait fictif de ${matchProfile.name}`:"Portrait volontairement flouté"} style={{filter:progress.revealed?"none":`blur(${Math.max(0,3-(progress.pct%20)/7)}px)`}}/>}
                {!progress.revealed&&<div className={"mv-photo-lock "+(match.consent&&match.count>0?"mv-lock-small":"")}><span><Lock size={22}/></span><strong>{!match.consent?"Photo toujours privée":`${progress.pct}% dévoilé`}</strong><small>{!match.consent?"La personne n’a pas autorisé le défloutage.":`${progress.left} messages avant la photo nette`}</small></div>}
                {progress.revealed&&<span className="mv-revealed"><Check size={15}/> Photo révélée avec accord</span>}
              </div>
              <h2>{matchProfile.name}, {matchProfile.age} ans <span className="mv-match-heart">♥</span></h2>
              <button className="mv-date-promo" onClick={()=>openDate(matchProfile)}><span><Phone size={22}/></span><span><strong>Rendez-vous mystère</strong><small>3 min de voix, sans dévoiler la photo</small></span><ChevronRight size={20}/></button>
              <div className="mv-progress-label"><span>{progress.revealed?"Première photo débloquée":"Défloutage progressif"}</span><b>{Math.min(progress.total,match.count)}/{progress.total} messages · {progress.pct}%</b></div>
              <div className="mv-progress"><i style={{width:`${progress.pct}%`}}/></div>
              {!premium&&<button className="mv-primary mv-gold" onClick={()=>switchView("premium")}><Crown size={19}/> Révèle plus vite avec Premium</button>}
              <div className="mv-count-actions"><button className="mv-secondary" onClick={()=>updateMatch(m=>({...m,count:Math.min(50,m.count+1)}))}>+ 1 message</button><button className="mv-secondary" onClick={()=>updateMatch(m=>({...m,count:Math.min(50,m.count+5)}))}>+ 5 messages</button></div>
              <button className="mv-reset" onClick={()=>updateMatch(m=>({...m,count:0}))}><RotateCcw size={14}/> Remettre à zéro</button>
              <label className="mv-consent"><input type="checkbox" checked={match.consent} onChange={e=>updateMatch(m=>({...m,consent:e.target.checked}))}/> {matchProfile.name} autorise la révélation (simulation)</label>
            </div>
            <div className="mv-privacy"><ShieldCheck size={18}/><span>La photo ne se révèle jamais sans match ni accord. Les portraits et voix sont synthétiques.</span></div>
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
            <div className="mv-comparison"><div><h3>Gratuit</h3><span>Voix, matchs, discussion</span><b>Photo nette à {threshold(false)} messages*</b></div><div><h3>Premium</h3><span>Tous les avantages</span><b>Photo nette à {threshold(true)} messages*</b></div></div>
            <p className="mv-caption">* Si la personne accepte de révéler sa photo.</p>
            <button className="mv-secondary" onClick={()=>switchView("matches")}>Voir l’effet sur le match <ChevronRight size={17}/></button>
          </>}
        </motion.section>
      </AnimatePresence>
      <footer className="mv-foot"><ShieldCheck size={13}/> Mode démonstration · aucune donnée réelle</footer>
      <nav className="mv-nav" aria-label="Navigation de la démo">
        {nav.map(({id,label,Icon})=><button type="button" key={id} onClick={()=>switchView(id)} className={view===id?"active":""} aria-current={view===id?"page":undefined}><Icon size={22} strokeWidth={view===id?2.45:1.75}/>{id==="matches"&&matches.length>0&&<b className="mv-badge">{matches.length}</b>}<span>{label}</span>{view===id&&<i/>}</button>)}
      </nav>
    </div>
  </main>;
}
