import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/alora-note-spotter/',
  plugins: [react()],
});
