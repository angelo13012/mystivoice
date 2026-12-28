import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

// This development branch defaults to an isolated local voice demo.
// Enabling live Firebase requires deliberate configuration and backend rule review.
const root = ReactDOM.createRoot(document.getElementById('root')!)
if (import.meta.env.VITE_ENABLE_LIVE_FIREBASE === 'true') {
  import('./App').then(({ default: App }) => root.render(<React.StrictMode><App /></React.StrictMode>))
} else {
  import('./screens/VoiceDemo').then(({ default: VoiceDemo }) => root.render(<React.StrictMode><VoiceDemo /></React.StrictMode>))
}

// The stable preview URL updates after each build. iOS may resume a suspended
// standalone web app; check for a new build when it returns to the foreground.
declare const __MEETVOICE_VERSION__: string;
if (import.meta.env.PROD && import.meta.env.VITE_ENABLE_LIVE_FIREBASE !== 'true') {
  let checking = false;
  const checkVersion = async () => {
    if (checking || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      const response = await fetch('/meetvoice-version.json', { cache:'no-store' });
      if (!response.ok) return;
      const data = await response.json() as {version?:string};
      if (data.version && data.version !== __MEETVOICE_VERSION__) {
        const url = new URL(location.href);
        if (url.searchParams.get('mv') !== data.version) {
          url.searchParams.set('mv', data.version);
          location.replace(url.href);
        }
      }
    } catch { /* Offline or protected preview: keep the current build. */ }
    finally { checking = false; }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void checkVersion(); });
  window.addEventListener('pageshow', () => void checkVersion());
}
