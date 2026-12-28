import { useEffect, useRef, useState } from "react";

export function useVoicePlayback(src?: string) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const item = audio.current;
    setPlaying(false); setError("");
    return () => { item?.pause(); };
  }, [src]);
  const stop = () => { audio.current?.pause(); setPlaying(false); };
  const toggle = async () => {
    const item = audio.current;
    if (!item || !src) return;
    if (!item.paused) { item.pause(); return; }
    setError("");
    try { await item.play(); }
    catch { setPlaying(false); setError("Cette présentation ne peut pas être lue pour le moment."); }
  };
  return { audio, playing, error, toggle, stop, onPlay: () => setPlaying(true), onPause: () => setPlaying(false), onError: () => { setPlaying(false); setError("Audio indisponible."); } };
}
