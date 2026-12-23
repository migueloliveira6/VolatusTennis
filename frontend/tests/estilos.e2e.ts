import type { Page } from '@playwright/test';
import { expect, test, verificarAspeto } from './ajudas';
import { esperado } from './referencia';

const FICHEIRO = 'analytics/clustering_dashboard.json';
const pesquisa = (page: Page) => page.getByRole('combobox', { name: 'Ver um jogador' });
const opcoes = (page: Page) => page.getByRole('option');
const ficha = (page: Page, nome: string) => page.getByRole('region', { name: `Ficha de ${nome}` });
const abrir = async (page: Page, url: string) => {
    await page.goto(`${url}#clustering`);
    await pesquisa(page).waitFor();
};
const virgula = (n: number, casas = 1) => `${n > 0 ? '+' : ''}${n.toFixed(casas).replace('.', ',')}`;

test('o ficheiro grande só é pedido ao abrir o separador', async ({ page, servidor }) => {
    const pedidos: string[] = [];
    page.on('request', r => pedidos.push(r.url()));
    await page.goto(servidor.url);
    await page.locator('#tab-previsoes article').first().waitFor();
    expect(pedidos.some(u => u.endsWith(FICHEIRO))).toBe(false);
    await page.getByRole('tab', { name: 'Estilos' }).click();
    await pesquisa(page).waitFor();
    expect(pedidos.filter(u => u.endsWith(FICHEIRO))).toHaveLength(1);
});

test('números, estilos em inglês e características em português', async ({ page, servidor }) => {
    await abrir(page, servidor.url);
    await expect(page.locator('#tab-clustering [data-teste=kpis] dd')).toHaveText(['4\u00a0544', '13', '7']);
    await expect(page.getByRole('region', { name: 'Que estilos há no circuito' }).getByRole('listitem')).toHaveText([
        '32,2% Developing / Limited Output 4\u00a0911 épocas', '28,3% Counterpuncher 4\u00a0309 épocas', '24,1% All-Court 3\u00a0666 épocas', '15,4% Serve Bot 2\u00a0347 épocas',
    ]);
    const grupos = page.locator('[data-teste=grupo]');
    await expect(grupos).toHaveCount(7);
    await expect(grupos.nth(2)).toContainText('Grupo 2: All-Court');
    await expect(grupos.nth(2)).toContainText('Ex.: Tallon Griekspoor, Aslan Karatsev, Andrea Arnaboldi, Guilherme Clezar');
    await expect(grupos.nth(0)).toContainText('Acima da média: ases, tie-breaks, agressividade no serviço, pontos ganhos com o 1.º serviço');
    await expect(page.getByRole('heading', { name: 'Perfil do grupo 0: Serve Bot' })).toBeVisible();
    const valores = esperado.estilos.casos.all!.perfil.series[0]!.valores;
    const perfil = await page.locator('[data-teste=perfil]').evaluateAll(l => l.map(li => li.lastElementChild!.textContent));
    expect(perfil).toEqual(valores.map(v => (Number(v.toFixed(1)) === 0 ? '0,0' : virgula(v))));
    await page.getByText('Detalhes técnicos').click();
    await expect(page.locator('details dl')).toHaveText('MétodoKMEANS, 7 gruposQualidade (silhouette)0,126Maior grupo3\u00a0666 épocas (24,1%)Registos15\u00a0233 épocas de jogador');
});

test('escolher um jogador com o teclado', async ({ page, servidor }) => {
    await abrir(page, servidor.url);
    await pesquisa(page).focus();
    await expect(opcoes(page)).toHaveCount(51);
    await expect(opcoes(page).first()).toHaveText('Todos os jogadores');
    await pesquisa(page).fill('sinner');
    await expect(opcoes(page)).toHaveText(['Todos os jogadores', 'Jannik Sinner']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { selected: true })).toHaveText('Jannik Sinner');
    await expect(pesquisa(page)).toHaveAttribute('aria-activedescendant', (await opcoes(page).nth(1).getAttribute('id'))!);
    await page.keyboard.press('Enter');
    await expect(opcoes(page)).toHaveCount(0);
    await expect(ficha(page, 'Jannik Sinner')).toHaveText('Jannik SinnerEstiloAll-CourtVitórias77,6%Superfície favoritaPiso rápidoTemporadas9, nos grupos 2 e 5');
    await expect(page.getByRole('heading', { name: 'Perfil do grupo de Jannik Sinner' })).toBeVisible();
    await expect(page.getByRole('img', { name: /em destaque, as 9 de Jannik Sinner/ })).toBeVisible();
    await expect(page.getByText('Tem épocas de Jannik Sinner')).toHaveCount(2);

    // Escape fecha sem mudar a escolha; Enter sem opção marcada escolhe o primeiro nome
    await pesquisa(page).fill('alcaraz');
    await page.keyboard.press('Escape');
    await expect(pesquisa(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(ficha(page, 'Jannik Sinner')).toBeVisible();
    await pesquisa(page).fill('carlos alcaraz');
    await page.keyboard.press('Enter');
    await expect(ficha(page, 'Carlos Alcaraz')).toBeVisible();
});

test('escolher com o rato, limpar e voltar a todos', async ({ page, servidor }) => {
    await abrir(page, servidor.url);
    const limpar = page.getByRole('button', { name: 'Mostrar todos' });
    await expect(limpar).toHaveCount(0);
    await pesquisa(page).fill('djokovic');
    await opcoes(page).filter({ hasText: 'Novak Djokovic' }).click();
    await expect(ficha(page, 'Novak Djokovic')).toBeVisible();
    await limpar.click();
    await expect(pesquisa(page)).toHaveValue('');
    await expect(pesquisa(page)).toBeFocused();
    await expect(page.getByRole('region', { name: 'Que estilos há no circuito' })).toBeVisible();
    await pesquisa(page).fill('djokovic');
    await opcoes(page).filter({ hasText: 'Todos os jogadores' }).click();
    await expect(pesquisa(page)).toHaveValue('');
    await pesquisa(page).fill('xyzxyz');
    await expect(page.getByText('Nenhum jogador encontrado.')).toBeVisible();
    await page.getByRole('heading', { name: 'Estilos de jogo' }).click();
    await expect(page.getByText('Nenhum jogador encontrado.')).toHaveCount(0);
});

test('erro e nova tentativa', async ({ page, servidor }) => {
    servidor.usar({ avariado: [FICHEIRO] });
    await page.goto(`${servidor.url}#clustering`);
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar os estilos de jogo. Verifique a ligação e tente de novo.');
    servidor.usar({ avariado: [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(pesquisa(page)).toBeVisible();
});

for (const largura of [1440, 900, 390, 360]) {
    test(`aspeto a ${largura} px, com e sem jogador`, async ({ page, servidor }) => {
        await page.setViewportSize({ width: largura, height: largura > 860 ? 900 : 844 });
        await abrir(page, servidor.url);
        await verificarAspeto(page, `estilos-${largura}`);
        await pesquisa(page).fill('jannik sinner');
        await page.keyboard.press('Enter');
        await ficha(page, 'Jannik Sinner').waitFor();
        await verificarAspeto(page, `estilos-jogador-${largura}`);
    });
}
