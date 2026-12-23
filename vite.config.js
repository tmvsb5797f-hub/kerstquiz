import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relatieve base ('./') zodat de app direct werkt op elke GitHub Pages-URL
// (zoals https://gebruikersnaam.github.io/kerstquiz/) én lokaal.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
