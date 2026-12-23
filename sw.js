/* VolatusTennis: service worker (app instalável e funcionamento offline).
 *
 * - Casca do site (HTML, CSS, JS, letras, ícones): cache primeiro, com versão.
 * - Dados (*.json de predicts/, analytics/, data/): rede primeiro, para as previsões nunca
 *   virem da cache havendo ligação; a cache só serve de reserva offline.
 * - Navegação: rede primeiro, com o index.html em cache como reserva offline.
 *
 * A versão e a lista da casca são preenchidas ao compilar (vite/sw.ts): não há nada para subir à mão.
 */
const VERSAO = '43d75ced5b';
const CASCA = [
    "./",
    "assets/Estatisticas-BzQ8yT76.css",
    "assets/Estatisticas-DJght6pm.js",
    "assets/Estilos-Bp74Jj34.js",
    "assets/Estilos-ZZZK46oN.css",
    "assets/GraficoLinha-BEuXFSiH.js",
    "assets/GraficoLinha-CI_3yS3z.css",
    "assets/Historico-D8Xkd4Be.css",
    "assets/Historico-pOtwmk31.js",
    "assets/index-Bl_AnuSC.css",
    "assets/index-CLmaEpdC.js",
    "assets/sofia-sans-extra-condensed-latin-ext-wght-normal-Cy_Zibko.woff2",
    "assets/sofia-sans-extra-condensed-latin-wght-normal-CF4o1LBE.woff2",
    "assets/sofia-sans-latin-ext-wght-normal-WAXdtJoO.woff2",
    "assets/sofia-sans-latin-wght-normal-B9fg0t1U.woff2",
    "assets/tema-DnYD-Krf.css",
    "assets/tema-Dvfumbi2.js",
    "favicon.ico",
    "fonts/marca.woff",
    "img/apple-touch-icon.png",
    "img/favicon-32.png",
    "img/icon-192.png",
    "img/icon-512.png",
    "img/icon-maskable-192.png",
    "img/icon-maskable-512.png",
    "img/logo-192.webp",
    "img/logo-mark.webp",
    "index.html",
    "site.webmanifest"
];
const CACHE_CASCA = `volatus-shell-${VERSAO}`;
const CACHE_DADOS = 'volatus-data';

self.addEventListener('install', event => {
    // 'reload' passa por cima da cache HTTP, para a casca ser toda da mesma versão
    event.waitUntil(caches.open(CACHE_CASCA).then(cache => cache.addAll(CASCA.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const nomes = await caches.keys();
        await Promise.all(nomes
            .filter(nome => nome.startsWith('volatus-shell-') && nome !== CACHE_CASCA)
            .map(nome => caches.delete(nome)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', event => {
    // a página pede para ativar já esta versão, ou quer saber qual é
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
    if (event.data === 'VERSAO') event.ports[0]?.postMessage(VERSAO);
});

async function redePrimeiro(pedido, nomeCache, reserva = pedido) {
    const cache = await caches.open(nomeCache);
    try {
        const resposta = await fetch(pedido);
        if (resposta.ok) cache.put(reserva, resposta.clone());
        return resposta;
    } catch (erro) {
        const guardada = await cache.match(reserva);
        if (guardada) return guardada;
        throw erro;
    }
}

async function cachePrimeiro(pedido) {
    const cache = await caches.open(CACHE_CASCA);
    const guardada = await cache.match(pedido);
    if (guardada) return guardada;
    const resposta = await fetch(pedido);
    if (resposta.ok) cache.put(pedido, resposta.clone());
    return resposta;
}

self.addEventListener('fetch', event => {
    const { request: pedido } = event;
    if (pedido.method !== 'GET') return;
    const url = new URL(pedido.url);
    // pedidos externos (ex.: Telegram) seguem sem passar pelo service worker
    if (url.origin !== self.location.origin) return;

    if (pedido.mode === 'navigate') {
        // guarda sempre a última versão do HTML em 'index.html' para abrir offline
        event.respondWith(redePrimeiro(pedido, CACHE_CASCA, 'index.html'));
    } else if (url.pathname.endsWith('.json')) {
        event.respondWith(redePrimeiro(pedido, CACHE_DADOS));
    } else {
        event.respondWith(cachePrimeiro(pedido));
    }
});
