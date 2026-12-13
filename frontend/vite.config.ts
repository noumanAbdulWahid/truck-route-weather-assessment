import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
        proxy: {
            '/api': {
                target: process.env.API_URL ?? 'http://backend:8000',
                changeOrigin: true,
            },
        },
    },
});
