import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { serviceWorker } from './vite/sw.ts';
import { tokensCss } from './vite/tokens.ts';

const DADOS_PUBLICADOS = { target: 'https://volatustennis.me', changeOrigin: true };

export default defineConfig({
    base: '/',
    plugins: [react(), tokensCss(), serviceWorker()],
    build: { target: 'es2022', assetsInlineLimit: 0 },
    // em desenvolvimento, os dados vêm do site publicado
    server: {
        port: 5173,
        proxy: { '/predicts': DADOS_PUBLICADOS, '/analytics': DADOS_PUBLICADOS, '/data': DADOS_PUBLICADOS },
    },
    test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], environment: 'node' },
});
