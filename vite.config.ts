import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const version = process.env.VERCEL_GIT_COMMIT_SHA || new Date().toISOString();
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'meetvoice-preview-version',
      generateBundle() {
        this.emitFile({ type:'asset', fileName:'meetvoice-version.json', source:JSON.stringify({ version }) });
      }
    },
  ],
  server: { host: "127.0.0.1", proxy: { "/pilot-api": "http://127.0.0.1:8787" } },
  define: { __MEETVOICE_VERSION__: JSON.stringify(version) },
})
