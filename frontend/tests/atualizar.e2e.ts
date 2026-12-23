import type { Page } from '@playwright/test';
import { expect, test } from './ajudas';

// quem deixa a app aberta de um dia para o outro tem de ver as previsões novas ao voltar
const titulo = (page: Page) => page.getByRole('heading', { level: 1 });
const jogos = (page: Page) => page.locator('#tab-previsoes article');
const voltar = (page: Page, evento = 'visibilitychange') => page.evaluate(e => (e === 'visibilitychange' ? document : window).dispatchEvent(new Event(e)), evento);

async function abrirAs20h(page: Page, url: string) {
    await page.clock.install({ time: new Date(2026, 9, 19, 20) });
    await page.goto(url);
    await page.clock.runFor(1_000);
    await expect(titulo(page)).toHaveText('Previsões de 20 de outubro');
}
function contarPedidos(page: Page) {
    const pedidos: string[] = [];
    page.on('request', r => { if (r.url().endsWith('.json')) pedidos.push(new URL(r.url()).pathname); });
    return pedidos;
}

test('ao voltar no dia seguinte, mostra as previsões novas', async ({ page, servidor }) => {
    await abrirAs20h(page, servidor.url);
    await page.getByRole('button', { name: 'Lyon' }).click();
    await expect(jogos(page)).toHaveCount(8);
    servidor.usar({ dia: '2026-12-16' });
    await page.clock.fastForward('13:00:00');
    await voltar(page);
    await expect(titulo(page)).toHaveText('Previsões de 16 de dezembro');
    await expect(jogos(page)).toHaveCount(1);
});

test('sem novidades, os filtros mantêm-se; e antes de 10 minutos não se pede nada', async ({ page, servidor }) => {
    await abrirAs20h(page, servidor.url);
    await page.getByRole('button', { name: 'Lyon' }).click();
    await expect(jogos(page)).toHaveCount(8);
    const pedidos = contarPedidos(page);
    await page.clock.fastForward('09:00');
    await voltar(page);
    await page.clock.runFor(500);
    expect(pedidos).toEqual([]);
    await page.clock.fastForward('02:00');
    await voltar(page);
    await expect.poll(() => [...pedidos].sort()).toEqual(['/predicts/predictions.json', '/predicts/status.json']);
    await page.clock.runFor(500);
    await expect(jogos(page)).toHaveCount(8);
    await expect(page.getByRole('button', { name: 'Lyon' })).toHaveAttribute('aria-pressed', 'true');
});

test('se falhar, ficam as que já lá estavam; quando a ligação volta, pede outra vez', async ({ page, servidor }) => {
    await abrirAs20h(page, servidor.url);
    servidor.usar({ dia: '2026-12-16', avariado: ['predicts/predictions.json', 'predicts/status.json'] });
    await page.clock.fastForward('13:00:00');
    const falha = page.waitForResponse(r => r.status() === 404);
    await voltar(page);
    await falha;
    await page.clock.runFor(500);
    await expect(titulo(page)).toHaveText('Previsões de 20 de outubro');
    await expect(jogos(page)).toHaveCount(20);
    await expect(page.getByRole('alert')).toHaveCount(0);
    servidor.usar({ avariado: [] });
    await voltar(page, 'online');
    await expect(titulo(page)).toHaveText('Previsões de 16 de dezembro');
});
