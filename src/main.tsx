import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

// This development branch defaults to an isolated local voice demo.
// Enabling live Firebase requires deliberate configuration and backend rule review.
const root = ReactDOM.createRoot(document.getElementById('root')!)
// Production remains the autonomous demo. The only real-account pilot runs on loopback with emulators.
if (import.meta.env.DEV && new URLSearchParams(location.search).get('pilot') === 'local' && ['localhost','127.0.0.1'].includes(location.hostname)) {
  import('./pilot/PilotApp').then(({default: PilotApp}) => root.render(<React.StrictMode><PilotApp /></React.StrictMode>))
} else {
  import('./screens/VoiceDemo').then(({ default: VoiceDemo }) => root.render(<React.StrictMode><VoiceDemo /></React.StrictMode>))
}

// The stable preview URL updates after each build. iOS may resume a suspended
// standalone web app; check for a new build when it returns to the foreground.
declare const __MEETVOICE_VERSION__: string;
if (import.meta.env.PROD) {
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
