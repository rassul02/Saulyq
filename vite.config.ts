import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API (backend/, uvicorn on 127.0.0.1:8000) is reached through the same origin, so the session cookie stays first-party.
const api = { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } };

export default defineConfig({ plugins: [react()], server: { proxy: api }, preview: { proxy: api } });
