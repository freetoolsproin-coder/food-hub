import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The API runs on port 4000. Passing /api through this server means a phone on the same
// Wi-Fi can open http://<computer-ip>:5173 and everything works.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4000' } },
  preview: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4000' } },
});
