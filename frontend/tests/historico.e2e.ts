import type { Page } from '@playwright/test';
import { expect, test, verificarAspeto } from './ajudas';
import { normalizar } from './normalizar';
import { esperado } from './referencia';

const painel = '#tab-historico';
const kpis = (page: Page) => page.locator(`${painel} [data-teste=kpis] dd`);
const linhas = (page: Page) => page.locator(`${painel} tbody tr`);
const abrir = async (page: Page, url: string) => {
    await page.goto(`${url}#historico`);
    await linhas(page).first().waitFor();
};

test('cada filtro dá os KPIs, as linhas e a calibração do site antigo', async ({ page, servidor }) => {
    await abrir(page, servidor.url);
    const campo = (nome: string) => page.getByRole('group', { name: 'Filtros do histórico' }).getByLabel(nome);
    for (const { filtro, kpis: antigos, contagem, primeiras, linhas: todas, banca, calibracao } of esperado.historico.casos) {
        const nome = JSON.stringify(filtro);
        await campo('Período').selectOption(String(filtro.periodo));
        await campo('Torneio').selectOption(filtro.torneio);
        await campo('Superfície').selectOption(filtro.superficie);
        await campo('Confiança').selectOption(String(filtro.confMin));
        await campo('Jogador').fill(filtro.jogador);
        await campo('Só apostas').setChecked(filtro.soApostas);

        await expect(kpis(page), nome).toHaveText(antigos.map(normalizar));
        await expect(page.getByText(contagem), nome).toBeVisible();
        await expect(linhas(page), nome).toHaveCount(primeiras);
        const mais = page.getByRole('button', { name: 'Mostrar mais' });
        if (primeiras < todas.length) await mais.click();
        await expect(mais).toHaveCount(0);
        const lidas = await linhas(page).evaluateAll(trs => trs.map(tr => [...(tr as HTMLTableRowElement).cells].map(c => c.innerText.split('\n').filter(Boolean).join(' · '))));
        expect(lidas, nome).toEqual(todas.map(([data, onde, jogo, previsao, resultado, odd, stake, lucro]) => [
            data!, `${jogo} · ${onde!.split(' · ').map(normalizar).join(' · ')}`, normalizar(previsao!), resultado!, normalizar(odd!), normalizar(stake!), normalizar(lucro!),
        ]));
        await expect(page.getByRole('img', { name: /^Banca acumulada/ })).toHaveCount(banca ? 1 : 0);
        await expect(page.getByText('Ainda não há apostas com stake registadas neste filtro.')).toHaveCount(banca ? 0 : 1);
        await expect(page.locator(`${painel} [data-teste=barra]`)).toHaveText(calibracao.rotulos.map((rotulo, i) => {
            const [, faixa, n] = /^(.*) \((\d+)\)$/.exec(rotulo)!;
            const [previsto, real] = [calibracao.series[0][i], calibracao.series[1][i]];
            const virgula = (v: number, casas: number) => v.toFixed(casas).replace('.', ',');
            return previsto == null || real == null ? `${faixa}–sem jogos`
                : `${faixa}${virgula(real, 0)}%previa ${virgula(previsto, 1)}%, em ${n} ${n === '1' ? 'jogo' : 'jogos'}`;
        }));
    }
});

test('mudar um filtro volta às 50 linhas e os filtros mantêm-se ao trocar de separador', async ({ page, servidor }) => {
    await abrir(page, servidor.url);
    await expect(linhas(page)).toHaveCount(50);
    await page.getByRole('button', { name: 'Mostrar mais' }).click();
    await expect(linhas(page)).toHaveCount(64);
    await page.getByLabel('Período').selectOption('90');
    await expect(linhas(page)).toHaveCount(50);
    await page.getByLabel('Jogador').fill('alcaraz');
    await expect(linhas(page)).toHaveCount(6);
    await page.getByRole('tab', { name: 'Previsões' }).click();
    await page.getByRole('tab', { name: 'Histórico' }).click();
    await expect(page.getByLabel('Jogador')).toHaveValue('alcaraz');
    await expect(linhas(page)).toHaveCount(6);
});

test('histórico ainda vazio', async ({ page, servidor }) => {
    await page.route('**/track_record.json', rota => rota.fulfill({ json: [] }));
    await page.goto(`${servidor.url}#historico`);
    await expect(page.getByText('Ainda não há previsões avaliadas. O histórico enche-se com as comparações diárias.')).toBeVisible();
    await expect(page.getByLabel('Período')).toHaveCount(0);
});

test('erro e nova tentativa', async ({ page, servidor }) => {
    servidor.usar({ avariado: ['analytics/track_record.json'] });
    await page.goto(`${servidor.url}#historico`);
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar o histórico. Verifique a ligação e tente de novo.');
    servidor.usar({ avariado: [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(linhas(page)).toHaveCount(50);
});

test('os gráficos não atrasam as Previsões', async ({ page, servidor }) => {
    const scripts: string[] = [];
    page.on('request', r => { if (r.resourceType() === 'script') scripts.push(r.url()); });
    await page.goto(servidor.url);
    await page.locator('#tab-previsoes article').first().waitFor();
    expect(scripts).toHaveLength(1);
});

for (const largura of [1440, 900, 390, 360]) {
    test(`aspeto a ${largura} px`, async ({ page, servidor }) => {
        await page.setViewportSize({ width: largura, height: largura > 860 ? 900 : 844 });
        await abrir(page, servidor.url);
        await page.getByRole('img', { name: /^Banca acumulada/ }).waitFor();
        await verificarAspeto(page, `historico-${largura}`);
    });
}
