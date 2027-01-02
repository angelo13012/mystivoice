# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## MeetVoice V5 — aperçu privé
Le prototype local utilise 20 profils adultes fictifs, des portraits synthétiques et des voix de démonstration. Les 18 nouvelles voix sont générées hors ligne avec Piper, modèle français MLS (125 locuteurs), entraîné sur Multilingual LibriSpeech, [OpenSLR 94](https://openslr.org/94/), données sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Les voix ne représentent pas les personnes des portraits. Attribution et scripts/messages des voix : `scripts/voice-sources.json`. Les autres deux profils conservent leurs sons historiques. Les portraits sont fictifs générés pour cette démo.
Les données, consentements, stats, choix, appels, abonnement et notifications sont des simulations locales uniquement. Un original de portrait fictif est livré côté navigateur pour la démo : avant une vraie mise en production, il faut protéger les originaux en stockage privé serveur, vérifier âge/identité, appliquer les règles d'accès et consentements côté serveur, mettre en place modération et signalements, appels et notifications réels, politiques RGPD, paiement et contrôle d'administration. Aucun service ni paiement réel n'est activé. Le code historique Firebase reste dans le projet ; ne pas activer `VITE_ENABLE_LIVE_FIREBASE` avant revue indépendante de ces règles.

Les fichiers `.mvpack` contiennent les médias de démo synthétiques compressés (format documenté dans `scripts/unpack-demo-assets.mjs`). `npm run build` et `npm run dev` les reconstituent dans `public`, sans réseau ni API. Ce format évite 174 fichiers binaires séparés sur GitHub.

## Pilote privé multi-utilisateur (branche distincte)

Voir [pilot/README.md](pilot/README.md). Le pilote utilise uniquement les émulateurs Firebase locaux, sans toucher à la démo V5 ni activer l'ancien client Firebase sur le serveur de production.
