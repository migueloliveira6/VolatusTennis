// Servidor dos testes: a casca (site antigo ou novo) e os dados congelados na mesma origem.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..');
const DADOS = join(FRONTEND, 'tests', 'dados');
const TIPOS = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
    '.webp': 'image/webp', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
};

/** @typedef {'2026-06-22' | '2026-10-20' | '2026-12-16' | '2026-11-24'} Dia */
/** @typedef {{ casca: string, dia: Dia, avariado: string[] }} Opcoes */

/**
 * @param {{ casca: string, dia?: Dia, porta?: number }} inicio
 * @returns {Promise<{ url: string, usar: (o: Partial<Opcoes>) => void, fechar: () => Promise<void> }>}
 */
export async function iniciar({ casca, dia = '2026-10-20', porta = 0 }) {
    /** @type {Opcoes} */
    const opcoes = { casca, dia, avariado: [] };

    const localizar = caminho => {
        if (caminho.startsWith('/predicts/')) return join(DADOS, 'dias', opcoes.dia, caminho.slice('/predicts/'.length));
        if (/^\/(analytics|data)\//.test(caminho)) return join(DADOS, 'comum', caminho);
        return join(opcoes.casca, caminho === '/' ? 'index.html' : caminho);
    };

    const servidor = createServer((pedido, resposta) => {
        const caminho = normalize(decodeURIComponent(new URL(pedido.url, 'http://x').pathname)).replaceAll('\\', '/');
        const ficheiro = localizar(caminho);
        const comprimido = !existsSync(ficheiro) && existsSync(`${ficheiro}.gz`);
        const real = comprimido ? `${ficheiro}.gz` : ficheiro;
        resposta.setHeader('Cache-Control', 'no-store');
        if (opcoes.avariado.includes(caminho.slice(1)) || !existsSync(real) || !statSync(real).isFile()) {
            // como o GitHub Pages: um 404 devolve uma página HTML
            resposta.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
            resposta.end('<!DOCTYPE html><title>404</title>');
            return;
        }
        if (comprimido) resposta.setHeader('Content-Encoding', 'gzip');
        resposta.writeHead(200, { 'Content-Type': TIPOS[extname(ficheiro)] ?? 'application/octet-stream' });
        resposta.end(readFileSync(real));
    });
    await new Promise(resolve => servidor.listen(porta, 'localhost', () => resolve(undefined)));
    const { port } = /** @type {import('node:net').AddressInfo} */ (servidor.address());
    return {
        url: `http://localhost:${port}/`,
        usar: novas => { Object.assign(opcoes, novas); },
        fechar: () => new Promise(resolve => {
            servidor.close(() => resolve(undefined));
            servidor.closeAllConnections();
        }),
    };
}
