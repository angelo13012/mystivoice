import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, AudioLines, Check, Clock3, Heart, Headphones, Lock, Mic, MicOff, Volume2, Flag, Pause, Phone, PhoneOff, Play, ShieldCheck, Sparkles, X } from "lucide-react";
import { useVoicePlayback } from "../hooks/useVoicePlayback";
import type { DemoProfile } from "./voiceDemoData";
import "./MysteryDate.css";

const QUESTIONS = [
  { title:"Ton petit bonheur", prompt:"Qu’est-ce qui te fait sourire dans une journée ordinaire ?",tag:"BRISER LA GLACE" },
  { title:"Un billet pour ailleurs", prompt:"Si tu pouvais partir demain, où irais-tu ?",tag:"RÊVER UN PEU" },
  { title:"Le déclic", prompt:"Qu’est-ce qui te donne envie de revoir quelqu’un ?",tag:"SE DÉCOUVRIR" },
] as const;
type Phase="invite"|"search"|"call"|"choice"|"result";
const CALL_SECONDS=180;
const getRemaining=(deadline:number,now:number)=>Math.max(0, Math.min(CALL_SECONDS,Math.ceil((deadline-now)/1000)));
const timeLabel=(s:number)=>`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
export function MysteryDate({profile,onClose,onReport,onBlock,deferResult=false}:{profile:DemoProfile;onClose:(mutual:boolean)=>void;onReport:()=>void;onBlock:()=>void;deferResult?:boolean}){
  const [phase,setPhase]=useState<Phase>("invite");
  const [muted,setMuted]=useState(false),[speaker,setSpeaker]=useState(true),[reported,setReported]=useState(false);
  const [step,setStep]=useState(0);
  const [seconds,setSeconds]=useState(CALL_SECONDS);
  const [partnerYes,setPartnerYes]=useState(true);
  const [choice,setChoice]=useState<boolean|null>(null);
  const deadline=useRef(0);
  const audioSrc=`/demo-date/${profile.id}-${step}.mp3`;
  const {registerAudio,playing,error,toggle,stop,onPlay,onPause,onError}=useVoicePlayback(audioSrc);
  const q=QUESTIONS[step];
  const finish=()=>{stop();setPhase("choice");};
  const start=()=>{setPhase("search");void toggle();};
  useEffect(()=>{if(phase!=="search")return;const t=setTimeout(()=>{deadline.current=Date.now()+CALL_SECONDS*1000;setSeconds(CALL_SECONDS);setPhase("call")},1200);return()=>clearTimeout(t)},[phase]);
  useEffect(()=>{
    if(phase!=="call")return;
    const tick=()=>{const left=getRemaining(deadline.current,Date.now());setSeconds(left);if(left===0)setPhase("choice");};
    const interval=setInterval(tick,250);
    return()=>clearInterval(interval);
  },[phase]);
  // Once the timer completes or a decision is displayed, the audio element
  // unmounts and the playback hook pauses it. Nothing is sent to any person.
  const decide=(yes:boolean)=>{setChoice(yes);setPhase("result");};
  const mutual=choice===true&&partnerYes;
  return <main className="md-root" style={{"--md-accent":profile.color} as React.CSSProperties}>
    <div className="md-shell">
      <header className="md-top"><button className="md-back" type="button" aria-label="Fermer le Blind Call" onClick={()=>{stop();onClose(false)}}><ArrowLeft size={22}/></button><span className="md-brand"><AudioLines size={21}/> meetvoice<span>.</span></span><span className="md-test"><i/> DÉMO</span></header>
      {(phase==="invite"||phase==="search"||phase==="call")&&<audio ref={registerAudio} key={audioSrc} src={audioSrc} onPlay={onPlay} onPause={onPause} onEnded={onPause} onError={onError} preload="auto" playsInline muted={!speaker}/>}
      <AnimatePresence mode="wait">
      <motion.section key={phase} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}} transition={{duration:.2}}>
        {phase==="invite"&&<>
          <div className="md-eyebrow"><Sparkles size={16}/> UNE RENCONTRE DIFFÉRENTE</div>
          <h1>Blind<br/><em>Call.</em></h1>
          <p className="md-lead">Trois minutes pour découvrir la personne derrière la voix, sans pression et sans photo.</p>
          <div className="md-invite">
            <div className="md-orb-wrap"><span className="md-ring large"/><span className="md-ring small"/><div className="md-orb"><AudioLines size={52} strokeWidth={1.5}/></div><div className="md-lock"><Lock size={16}/></div></div>
            <h2>{profile.name}, {profile.age} ans</h2><p>Profil fictif</p>
            <div className="md-perks"><span><Clock3 size={15}/> 3 min</span><span><Lock size={15}/> Photo masquée</span><span><Heart size={15}/> Choix mutuel</span></div>
          </div>
          <div className="md-how"><h3>Comment ça marche ?</h3><div><span>01</span> Laissez les questions briser la glace.</div><div><span>02</span> Écoutez la voix et répondez à votre rythme.</div><div><span>03</span> Choisissez chacun si vous voulez continuer.</div></div>
          <label className="md-scenario"><input type="checkbox" checked={partnerYes} onChange={e=>setPartnerYes(e.target.checked)}/> Simuler un partenaire qui souhaite continuer</label>
          <button type="button" className="md-primary" onClick={start}><Phone size={20}/> Lancer le rendez-vous fictif</button>
          <p className="md-info"><ShieldCheck size={17}/> Simulation : réponses préenregistrées, pas de vrai appel et aucun micro utilisé.</p>
        </>}
        {phase==="search"&&<div className="md-invite"><div className="md-orb-wrap speaking"><span className="md-ring large"/><span className="md-ring small"/><div className="md-orb"><AudioLines size={52}/></div></div><h2>À la recherche d’une voix…</h2><p>Compatibilité et disponibilité simulées.</p></div>}
        {phase==="call"&&<>
          <div className="md-eyebrow"><i className="md-live"/> RENDEZ-VOUS VOCAL SIMULÉ</div>
          <div className="md-time-circle" style={{background:`conic-gradient(#c69aff ${seconds/CALL_SECONDS*100}%,#40314e 0)`}}><div className="md-time" aria-label="Temps restant">{timeLabel(seconds)}</div></div>
          <div className="md-timer-line"><i style={{width:`${seconds/CALL_SECONDS*100}%`}}/></div>
          <div className="md-oncall">
            <div className={"md-orb-wrap "+(playing?"speaking":"")}><span className="md-ring large"/><span className="md-ring small"/><div className="md-orb"><AudioLines size={56} strokeWidth={1.5}/></div><div className="md-lock"><Lock size={16}/></div></div>
            <h2>{profile.name}</h2><p>{playing?"Voix de démonstration en cours":"À toi de jouer"}</p>
          </div>
          <div className="md-prompt">
            <div className="md-prompt-top"><span><Sparkles size={14}/> {q.tag}</span><b>{step+1}/3</b></div>
            <h3>{q.title}</h3><p>{q.prompt}</p>
            <button type="button" className="md-listen" onClick={()=>void toggle()}>{playing?<Pause size={18}/>:<Play size={18} fill="currentColor"/>}{playing?"Mettre en pause":`Écouter la réponse de ${profile.name}`}</button>
            {error&&<p role="alert" className="md-error">{error}</p>}
          </div>
          <div className="md-control-row"><button type="button" onClick={()=>setMuted(!muted)} aria-pressed={muted}>{muted?<MicOff size={20}/>:<Mic size={20}/>}<span>{muted?"Micro coupé":"Micro simulé"}</span></button><button type="button" onClick={()=>setSpeaker(!speaker)} aria-pressed={speaker}><Volume2 size={20}/><span>{speaker?"Son activé":"Son coupé"}</span></button><button type="button" onClick={()=>{onReport();setReported(true)}}><Flag size={20}/><span>{reported?"Signalé":"Signaler"}</span></button></div><p className="md-mic-note"><ShieldCheck size={15}/> Le micro n’est ni enregistré ni transmis. <button onClick={()=>{stop();onBlock();onClose(false)}} className="md-block">Bloquer</button></p>
          <div className="md-call-actions"><button type="button" className="md-end" onClick={finish} aria-label="Terminer le test"><PhoneOff size={22}/></button><button type="button" className="md-primary" onClick={()=>{stop();if(step<2)setStep(s=>s+1);else setPhase("choice");}}>{step<2?"Question suivante":"Terminer et choisir"} <ArrowRight size={18}/></button></div>
          <div className="md-caption">Tu peux raccrocher avant la fin des 3 minutes.</div>
        </>}
        {phase==="choice"&&<>
          <div className="md-eyebrow"><Heart size={15}/> LE MOMENT DE CHOISIR</div><h1>Et si ça<br/><em>continuait ?</em></h1><p className="md-lead">Ton choix reste privé. Dans l’application réelle, vous ne connaîtrez le résultat que si vous avez tous les deux choisi de continuer.</p>
          <div className="md-decision"><div className="md-orb-wrap"><span className="md-ring small"/><div className="md-orb"><Headphones size={48}/></div></div><h2>Rendez-vous terminé</h2><p>As-tu envie de continuer à découvrir {profile.name} ?</p></div>
          <button type="button" className="md-primary" onClick={()=>decide(true)}><Heart size={20}/> J’aimerais continuer</button><button type="button" className="md-secondary" onClick={()=>decide(false)}><X size={20}/> Je préfère en rester là</button>
          <p className="md-caption">Dans cette démo, la réponse du partenaire est simulée.</p>
        </>}
        {phase==="result"&&<>
          <div className="md-eyebrow"><Sparkles size={15}/> RÉSULTAT DE LA SIMULATION</div>
          <div className={"md-result "+(mutual?"mutual":"")}>
            <div className="md-result-icon">{mutual?<Heart size={54} fill="currentColor"/>:<ShieldCheck size={50}/>}</div>
            <h1>{deferResult?<>Choix<br/><em>enregistré.</em></>:mutual?<>C’est un<br/><em>double déclic !</em></>:<>Tout va bien.<br/><em>À ton rythme.</em></>}</h1>
            <p>{deferResult?"Les résultats seront révélés après les trois rencontres.":mutual?`Toi et ${profile.name} avez choisi de continuer dans cette simulation. Votre conversation peut se poursuivre.`:"Pas de pression : le rendez-vous est terminé. Aucun résultat personnel n’est envoyé dans cette démonstration."}</p>
            <div className="md-result-tag">{mutual?<Check size={16}/>:<Lock size={16}/>} {deferResult?"Choix privé":mutual?"Choix mutuel fictif":"Choix privé"}</div>
          </div>
          <button type="button" className="md-primary" onClick={()=>onClose(mutual)}>Retour <ArrowRight size={18}/></button>
          <button type="button" className="md-secondary" onClick={()=>{setChoice(null);setStep(0);setSeconds(CALL_SECONDS);setPhase("invite")}}>Rejouer le test</button>
        </>}
      </motion.section>
      </AnimatePresence>
      <footer className="md-footer"><ShieldCheck size={14}/> Aucun enregistrement ni appel réel.</footer>
    </div>
  </main>
}
