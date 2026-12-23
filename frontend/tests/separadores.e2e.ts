import { expect, test } from './ajudas';

const ativo = '[id^=tabbtn-][aria-selected=true]';

test('setas, Home e End mudam de separador, foco e hash', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    await expect(page.locator(ativo)).toHaveText('Previsões');
    await page.locator(ativo).focus();
    for (const [tecla, nome, hash] of [
        ['ArrowRight', 'Estatísticas', '#estatisticas'], ['End', 'Estilos', '#clustering'], ['ArrowRight', 'Previsões', '#previsoes'],
        ['ArrowLeft', 'Estilos', '#clustering'], ['Home', 'Previsões', '#previsoes'],
    ] as const) {
        await page.keyboard.press(tecla);
        await expect(page.locator(ativo)).toHaveText(nome);
        await expect(page.locator(ativo)).toBeFocused();
        expect(new URL(page.url()).hash).toBe(hash);
        await expect(page.locator(`#tab-${hash.slice(1)}`)).toBeVisible();
        await expect(page.locator('[role=tabpanel]:visible')).toHaveCount(1);
    }
    await expect(page.locator('[id^=tabbtn-][tabindex="0"]')).toHaveCount(1);
});

test('abre o separador do endereço e segue as mudanças do hash', async ({ page, servidor }) => {
    await page.goto(`${servidor.url}?source=pwa#historico`);
    await expect(page.locator(ativo)).toHaveText('Histórico');
    await page.evaluate(() => { location.hash = '#clustering'; });
    await expect(page.locator(ativo)).toHaveText('Estilos');
    await page.evaluate(() => { location.hash = '#xpto'; });
    await expect(page.locator(ativo)).toHaveText('Estilos');
});

test('um hash desconhecido abre as Previsões', async ({ page, servidor }) => {
    await page.goto(`${servidor.url}#xpto`);
    await expect(page.locator(ativo)).toHaveText('Previsões');
});

test('no telemóvel os separadores ficam em baixo, com alvos de 44 px', async ({ page, servidor }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(servidor.url);
    const caixas = await page.locator('[role=tab]').evaluateAll(l => l.map(e => e.getBoundingClientRect().toJSON()));
    expect(caixas).toHaveLength(4);
    for (const c of caixas) {
        expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(44);
        expect(c.bottom).toBeGreaterThan(820);
    }
});

test('Telegram, aviso legal e créditos', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    const telegram = page.getByRole('link', { name: 'Receber as previsões no canal do Telegram (abre noutra janela)' });
    await expect(telegram).toHaveAttribute('href', 'https://t.me/+d6AKCEp2-9E2NTI0');
    const rodape = page.getByRole('contentinfo');
    await expect(rodape).toHaveText('Informação estatística, não é aconselhamento de apostas. O stake sugerido é uma fração da banca (Kelly fracionado).'
        + 'Dados históricos: TennisMyLife (uso não comercial). Jogos e odds: BetExplorer.');
    await expect(rodape.getByRole('link', { name: 'TennisMyLife' })).toHaveAttribute('href', 'https://stats.tennismylife.org/');
    await expect(rodape.getByRole('link', { name: 'BetExplorer' })).toHaveAttribute('href', 'https://www.betexplorer.com/tennis/');
});

test('se o código de um separador não carregar, há mensagem e nova tentativa', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    await page.route('**/assets/*.js', rota => rota.abort());
    await page.getByRole('tab', { name: 'Histórico' }).click();
    await expect(page.getByText('Não foi possível abrir este separador. Verifique a ligação e tente de novo.')).toBeVisible();
    await page.unroute('**/assets/*.js');
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator(ativo)).toHaveText('Histórico');
    await expect(page.getByRole('heading', { name: 'Histórico', level: 1 })).toBeVisible();
});
