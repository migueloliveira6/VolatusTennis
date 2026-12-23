import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { ANTIGO, expect, NOVO, test, verificarAspeto } from './ajudas';

test.use({ serviceWorkers: 'allow' });

const JOGOS = 20;

const VERSAO = /name="versao" content="([0-9a-f]{10})"/;
const versaoNova = () => VERSAO.exec(readFileSync(join(NOVO, 'index.html'), 'utf8'))![1]!;
const aviso = (page: Page) => page.getByText('Há uma versão nova do site.');
const novo = (page: Page) => page.locator('#raiz');
const jogos = (page: Page) => page.locator('#tab-previsoes article');
/** Vazio se a página estiver a recarregar nesse instante. */
const caches_ = (page: Page) => page.evaluate(async () => (await caches.keys()).sort()).catch(() => []);
/** Espera que haja um service worker a mandar na página. */
const controlada = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

/** Uma cópia do site compilado, com outra versão. */
function versaoSeguinte() {
    const pasta = mkdtempSync(join(tmpdir(), 'volatus-'));
    cpSync(NOVO, pasta, { recursive: true });
    for (const ficheiro of ['index.html', 'sw.js']) {
        const caminho = join(pasta, ficheiro);
        writeFileSync(caminho, readFileSync(caminho, 'utf8').replaceAll(versaoNova(), 'abcdef0123'));
    }
    return { pasta, apagar: () => rmSync(pasta, { recursive: true, force: true }) };
}

test('quem tinha o site antigo recebe o novo, sem avisos, e as caches antigas desaparecem', async ({ page, servidor }) => {
    servidor.usar({ casca: ANTIGO });
    await page.goto(servidor.url);
    await controlada(page);
    await page.reload();
    await expect.poll(() => caches_(page)).toEqual(['volatus-data', 'volatus-shell-v5']);

    servidor.usar({ casca: NOVO });
    await page.reload();
    await expect(jogos(page).first()).toBeVisible();
    await expect.poll(() => caches_(page)).toEqual(['volatus-data', `volatus-shell-${versaoNova()}`]);
    await expect(aviso(page)).toHaveCount(0);
    await expect(novo(page)).toBeVisible();
});

test('sem rede, abre com as últimas previsões e avisa', async ({ page, context, servidor }) => {
    await page.goto(servidor.url);
    await controlada(page);
    await page.reload(); // esta visita já passa pelo service worker e guarda os dados
    await expect(jogos(page)).toHaveCount(JOGOS);
    await expect(page.getByText('Sem ligação: a mostrar os últimos dados guardados.')).toHaveCount(0);

    await context.setOffline(true);
    await page.goto(`${servidor.url}?source=pwa`);
    await expect(jogos(page)).toHaveCount(JOGOS);
    await expect(page.getByText('Sem ligação: a mostrar os últimos dados guardados.')).toBeVisible();
    // os outros separadores também abrem, mesmo sem nunca terem sido visitados
    await page.goto(`${servidor.url}?source=pwa#historico`);
    await expect(page.getByRole('heading', { name: 'Histórico', exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar o histórico.');
    await context.setOffline(false);
    await expect(page.getByText('Sem ligação: a mostrar os últimos dados guardados.')).toHaveCount(0);
});

test('com a página aberta, uma versão nova só entra quando a pessoa pede', async ({ page, servidor }) => {
    const seguinte = versaoSeguinte();
    try {
        await page.goto(servidor.url);
        await controlada(page);
        await page.evaluate(() => { (window as { mesma?: boolean }).mesma = true; });
        servidor.usar({ casca: seguinte.pasta });
        // é o que a página faz ao voltar a ficar visível
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await expect(aviso(page)).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await verificarAspeto(page, 'aviso-390');
        expect(await page.evaluate(() => (window as { mesma?: boolean }).mesma)).toBe(true);
        expect(await page.locator('meta[name=versao]').getAttribute('content')).toBe(versaoNova());

        await page.getByRole('button', { name: 'Atualizar' }).click();
        await expect(page.locator('meta[name=versao][content=abcdef0123]')).toHaveCount(1);
        await expect(aviso(page)).toHaveCount(0);
        await expect.poll(() => caches_(page)).toEqual(['volatus-data', 'volatus-shell-abcdef0123']);
    } finally {
        seguinte.apagar();
    }
});

test('com dois separadores do browser abertos, "Atualizar" funciona em ambos', async ({ page, context, servidor }) => {
    const seguinte = versaoSeguinte();
    try {
        await page.goto(servidor.url);
        await controlada(page);
        const outro = await context.newPage();
        servidor.usar({ casca: seguinte.pasta });
        await outro.goto(servidor.url); // já é a versão nova: ativa-a em silêncio
        await expect(aviso(page)).toBeVisible();
        await expect(aviso(outro)).toHaveCount(0);
        await page.getByRole('button', { name: 'Atualizar' }).click();
        await expect(page.locator('meta[name=versao][content=abcdef0123]')).toHaveCount(1);
    } finally {
        seguinte.apagar();
    }
});

test('voltar ao site antigo também funciona', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    await controlada(page);
    servidor.usar({ casca: ANTIGO });
    await page.reload();
    await expect(page.locator('.app-header')).toBeVisible();
    await page.locator('#updateBtn').click();
    await expect.poll(() => caches_(page)).toEqual(['volatus-data', 'volatus-shell-v5']);
    await expect(page.locator('.app-header')).toBeVisible();
});

test('havendo rede, as previsões vêm sempre da rede', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    await controlada(page);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Previsões de 20 de outubro' })).toBeVisible();
    servidor.usar({ dia: '2026-12-16' });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Previsões de 16 de dezembro' })).toBeVisible();
});

test('os atalhos da app abrem o separador certo', async ({ page, servidor }) => {
    const manifesto = await (await page.request.get(`${servidor.url}site.webmanifest`)).json() as { start_url: string; shortcuts: { url: string }[] };
    expect(manifesto.start_url).toBe('/?source=pwa');
    for (const { url } of manifesto.shortcuts) {
        await page.goto('about:blank');
        await page.goto(new URL(url, servidor.url).href);
        await expect(page.locator(`#tab-${url.split('#')[1]}`)).toBeVisible();
    }
});

test('a casca guardada não leva o que não é preciso', () => {
    const [, lista] = /const CASCA = (\[.*?\]);/s.exec(readFileSync(join(NOVO, 'sw.js'), 'utf8'))!;
    const casca = JSON.parse(lista!) as string[];
    expect(casca).toEqual(expect.arrayContaining(['./', 'index.html', 'favicon.ico', 'site.webmanifest', 'fonts/marca.woff', 'img/icon-192.png']));
    expect(casca.some(c => /^assets\/Historico-.*\.js$/.test(c))).toBe(true);
    expect(casca.filter(c => /og-image|\.map$|sw\.js|\.json$/.test(c))).toEqual([]);
});

test.describe('abertura', () => {
    test.use({ serviceWorkers: 'block' });
    const abertura = (page: Page) => page.locator('#abertura');

    test('sai com as previsões, com animação, e nunca antes de 700 ms', async ({ page, servidor }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.clock.install({ time: new Date('2026-10-20T10:00:00') });
        await page.clock.pauseAt(new Date('2026-10-20T10:00:01'));
        await page.goto(servidor.url);
        await expect(jogos(page).first()).toBeAttached();
        await page.clock.runFor(600);
        await expect(abertura(page)).toBeVisible();
        await expect(abertura(page)).not.toHaveClass(/a-sair/);
        await page.clock.runFor(200);
        await expect(abertura(page)).toHaveClass(/a-sair/);
        await page.clock.runFor(1_000);
        await expect(abertura(page)).toHaveCount(0);
    });

    test('sai com erro', async ({ page, servidor }) => {
        servidor.usar({ avariado: ['predicts/predictions.json'] });
        await page.goto(servidor.url);
        await expect(abertura(page)).toHaveCount(0);
        await expect(page.getByRole('alert')).toBeVisible();
    });

    test('se os dados não chegarem, sai aos 8 segundos', async ({ page, servidor }) => {
        await page.route('**/predicts/*.json', () => undefined); // nunca responde
        await page.clock.install({ time: new Date('2026-10-20T10:00:00') });
        await page.clock.pauseAt(new Date('2026-10-20T10:00:01'));
        await page.goto(servidor.url);
        await expect(page.locator('#tab-previsoes')).toBeAttached();
        await page.clock.runFor(7_800);
        await expect(abertura(page)).toBeVisible();
        await page.clock.runFor(300);
        await expect(abertura(page)).toHaveCount(0);
        await expect(page.getByText('A carregar previsões…')).toBeVisible();
    });
});

test.describe('instalar', () => {
    test.use({ serviceWorkers: 'block' });
    const instalar = (page: Page) => page.getByRole('button', { name: 'Instalar a app' });

    test('no Android e no computador, quando o browser o permite', async ({ page, servidor }) => {
        await page.goto(servidor.url);
        await expect(jogos(page).first()).toBeVisible();
        await expect(instalar(page)).toHaveCount(0);
        await page.evaluate(() => {
            const pedido = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
                prompt: () => { document.title = 'pedido'; return Promise.resolve(); },
                userChoice: Promise.resolve({ outcome: 'accepted' }),
            });
            window.dispatchEvent(pedido);
        });
        await instalar(page).click();
        await expect(page).toHaveTitle('pedido');
        await expect(instalar(page)).toHaveCount(0);
    });

    test.describe('no iPhone', () => {
        test.use({
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
            viewport: { width: 360, height: 780 },
        });
        test('mostra as instruções', async ({ page, servidor }) => {
            await page.goto(servidor.url);
            await instalar(page).click();
            const dialogo = page.getByRole('dialog', { name: 'Instalar no iPhone' });
            await expect(dialogo.getByRole('listitem')).toHaveText([
                /No Safari, toque no botão Partilhar/, 'Deslize e escolha Adicionar ao ecrã principal.', 'Toque em Adicionar. O VolatusTennis fica no ecrã principal como uma app.',
            ]);
            await verificarAspeto(page, 'instalar-iphone-360');
            await dialogo.getByRole('button', { name: 'Fechar' }).click();
            await expect(dialogo).toHaveCount(0);
            await expect(instalar(page)).toBeFocused();
        });
    });
});
