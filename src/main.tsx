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
