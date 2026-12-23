import type { Page } from '@playwright/test';
import { expect, test, verificarAspeto } from './ajudas';
import { normalizar } from './normalizar';
import { esperado } from './referencia';

const { kpis, porMes, porFaixa, top10 } = esperado.estatisticas;
const lista = (page: Page) => page.locator('#top10 li');
const milhar = (n: string) => n.replace(/(\d)(\d{3})$/, '$1\u00a0$2');

test('acerto global, por mês e por confiança iguais ao site antigo', async ({ page, servidor }) => {
    await page.goto(`${servidor.url}#estatisticas`);
    await expect(page.locator('[data-teste=acerto] p')).toHaveText([
        `${normalizar(kpis.accuracy)} de acerto: ${milhar(kpis.correct)} previsões certas`,
        `${milhar(kpis.wrong)} erradas, em ${milhar(kpis['total-preds'])}`,
    ]);
    await expect(page.locator('#tab-estatisticas [data-teste=barra]')).toHaveText(porFaixa.rotulos.map((r, i) =>
        new RegExp(`^${normalizar(r)}${porFaixa.series[0]!.valores[i]!.toFixed(1).replace('.', ',')}%\\d+ de \\d+ certas$`)));
    await expect(page.getByText('368 de 681 certas')).toBeVisible();
    const grafico = page.getByRole('img', { name: /^Acerto por mês/ });
    for (const valor of porMes.series[0]!.valores) await expect(grafico).toHaveAccessibleName(new RegExp(` ${valor!.toFixed(1).replace('.', ',')}%[;.]`));
    await expect(page.getByText('Ponto vazio: menos de 20 previsões nesse mês')).toContainText('dez: 2');
});

test('o Top 10 muda de superfície com o rato e com as setas', async ({ page, servidor }) => {
    await page.goto(`${servidor.url}#estatisticas`);
    const textos = (piso: 'hard' | 'clay' | 'grass') => top10[piso].map(j => `${j.nome} ${j.elo}`);
    const piso = (nome: string) => page.getByRole('tab', { name: nome });
    await expect(lista(page)).toHaveText(textos('hard'));
    await piso('Terra batida').click();
    await expect(lista(page)).toHaveText(textos('clay'));
    await page.keyboard.press('ArrowRight');
    await expect(piso('Relva')).toBeFocused();
    await expect(piso('Relva')).toHaveAttribute('aria-selected', 'true');
    await expect(lista(page)).toHaveText(textos('grass'));
    await page.keyboard.press('ArrowRight');
    await expect(lista(page)).toHaveText(textos('hard'));
    // trocar de superfície não mexe no separador da página
    await expect(page).toHaveURL(/#estatisticas$/);
});

test('sem o Top 10, o erro fica só nessa parte', async ({ page, servidor }) => {
    servidor.usar({ avariado: ['data/top10_by_surface.json'] });
    await page.goto(`${servidor.url}#estatisticas`);
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar o Top 10 e a evolução do ELO.');
    await expect(page.locator('[data-teste=acerto]')).toBeVisible();
    servidor.usar({ avariado: [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(lista(page)).toHaveCount(10);
    await expect(page.getByRole('img', { name: /^Evolução do ELO até 5 de abril de 2026/ })).toBeVisible();
});

test('sem as estatísticas globais, erro do separador e nova tentativa', async ({ page, servidor }) => {
    servidor.usar({ avariado: ['analytics/accuracy_by_date.json'] });
    await page.goto(`${servidor.url}#estatisticas`);
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar as estatísticas. Verifique a ligação e tente de novo.');
    servidor.usar({ avariado: [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(lista(page)).toHaveCount(10);
});

test('sem dados ainda', async ({ page, servidor }) => {
    await page.route('**/accuracy_by_*.json', rota => rota.fulfill({ json: [] }));
    await page.route('**/{top10_by_surface,elo_trends}.json', rota => rota.fulfill({ json: {} }));
    await page.goto(`${servidor.url}#estatisticas`);
    for (const texto of ['Ainda sem dados de evolução por data.', 'Ainda sem dados por faixa de confiança.', 'Sem dados disponíveis para esta superfície.', 'Ainda sem dados da evolução do ELO.']) {
        await expect(page.getByText(texto)).toBeVisible();
    }
});

for (const largura of [1440, 900, 390, 360]) {
    test(`aspeto a ${largura} px`, async ({ page, servidor }) => {
        await page.setViewportSize({ width: largura, height: largura > 860 ? 900 : 844 });
        await page.goto(`${servidor.url}#estatisticas`);
        await page.getByRole('img', { name: /^Evolução do ELO/ }).waitFor();
        await verificarAspeto(page, `estatisticas-${largura}`);
    });
}
