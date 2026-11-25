import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// port of the backend server, can be changed with the SERVER_PORT env variable
const serverPort = process.env.SERVER_PORT || 3001;

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:' + serverPort,
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/setup.js',
  },
});
