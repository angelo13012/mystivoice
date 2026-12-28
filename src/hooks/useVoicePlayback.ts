import { useCallback, useEffect, useRef, useState } from "react";

type State = { source?: string; playing: boolean; error: string };
export function useVoicePlayback(src?: string) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<State>({ playing: false, error: "" });
  const registerAudio = useCallback((node: HTMLAudioElement | null) => {
    if (audio.current !== node) audio.current?.pause();
    audio.current = node;
  }, []);
  const playing = state.source === src && state.playing;
  const error = state.source === src ? state.error : "";
  useEffect(() => {
    const item = audio.current;
    return () => { item?.pause(); };
  }, [src]);
  const stop = () => {
    audio.current?.pause();
    setState({ source: src, playing: false, error: "" });
  };
  const toggle = async () => {
    const item = audio.current;
    if (!item || !src) return;
    if (!item.paused) { item.pause(); return; }
    setState({ source: src, playing: false, error: "" });
    try { await item.play(); }
    catch { setState({ source: src, playing: false, error: "Cette présentation ne peut pas être lue pour le moment." }); }
  };
  return {
    registerAudio, playing, error, toggle, stop,
    onPlay: () => setState({ source: src, playing: true, error: "" }),
    onPause: () => setState(prev => ({ source: src, playing: false, error: prev.source === src ? prev.error : "" })),
    onError: () => setState({ source: src, playing: false, error: "Audio indisponible." }),
  };
}
