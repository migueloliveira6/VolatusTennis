import type { Page } from '@playwright/test';
import { destaque, filtrar, lerJogos } from '../src/regras/previsoes';
import { defeitos, expect, test, verificarAspeto } from './ajudas';
import { normalizar } from './normalizar';
import { DIAS_COM_JOGOS, previsoesDe, previsoesEsperadas } from './referencia';

const painel = '#tab-previsoes';

/** O que a página mostra, no formato de tests/esperado.json, com as linhas todas abertas. */
async function lerPrevisoes(page: Page) {
    await page.locator(`${painel} h1`).waitFor();
    await page.locator(`${painel} article`).first().waitFor();
    await page.evaluate(() => document.querySelectorAll<HTMLElement>('#tab-previsoes article [aria-expanded=false]').forEach(b => b.click()));
    await expect(page.locator(`${painel} article [aria-expanded=false]`)).toHaveCount(0);
    return page.locator(painel).evaluate(p => {
        const texto = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
        const chave = (a: Element) => [...a.querySelectorAll('[data-teste=nome]')].map(texto).join(' | ');
        const factos = (a: Element) => Object.fromEntries([...a.querySelectorAll('dl > div')].map(d => [texto(d.querySelector('dt')), texto(d.querySelector('dd'))]));
        const jogos = Object.fromEntries([...p.querySelectorAll('article')].map(a => [chave(a), {
            odds: [...a.querySelectorAll('[data-teste=odd]')].map(o => texto(o).replace(/^odd /i, '')),
            probs: [...a.querySelectorAll('[data-teste=prob]')].map(texto),
            vencedor: [...a.querySelectorAll('[data-teste=lado]')].findIndex(l => texto(l).includes('Previsão do modelo')) + 1,
            elo: factos(a)['Diferença de ELO'], confrontos: factos(a)['Confrontos diretos'],
            stake: factos(a)['Stake sugerido'] ?? texto(a.querySelector('[data-teste=aposta]')).replace(/^Stake sugerido ?/, '').replace(/%da/, '% da'),
            roi: factos(a)['ROI esperado'], nota: texto(a.querySelector('[data-teste=nota]')),
        }]));
        return {
            kpis: [...p.querySelectorAll('[data-teste=kpis] dd')].map(texto),
            filtros: [...p.querySelectorAll('[role=group] button')].map(texto),
            destaque: chave(p.querySelector('article')!),
            jogos,
            grupos: [...p.querySelectorAll('section[data-teste=grupo]')].map(s => ({
                titulo: texto(s.querySelector('h2')), jogos: [...s.querySelectorAll('article')].map(chave),
            })),
        };
    });
}

for (const dia of DIAS_COM_JOGOS) {
    test(`${dia}: a página mostra o mesmo que o site antigo`, async ({ page, servidor }) => {
        servidor.usar({ dia });
        await page.goto(servidor.url);
        const lido = await lerPrevisoes(page);
        const antigo = previsoesEsperadas(dia);
        const caso = antigo.casos[0]!;

        expect(lido.kpis).toEqual(Object.values(caso.kpis).map(normalizar));
        const emDestaque = destaque(lerJogos(previsoesDe(dia)))!;
        expect(lido.destaque).toBe(`${emDestaque.p1} | ${emDestaque.p2}`);
        expect(Object.keys(lido.jogos)).toHaveLength(Object.keys(antigo.jogos).length);
        for (const [chave, a] of Object.entries(antigo.jogos)) {
            const semValorNoDestaque = chave === lido.destaque && !a.comValor;
            expect(lido.jogos[chave], chave).toEqual({
                odds: a.odds.map(normalizar), probs: a.probs.map(normalizar), vencedor: a.vencedor, elo: a.elo, confrontos: a.confrontos,
                stake: semValorNoDestaque ? 'Sem apostaAs odds não compensam' : normalizar(a.stake), roi: normalizar(a.roi), nota: normalizar(a.nota),
            });
        }
        // a ordem é a mesma, sem o jogo que está em destaque
        const semDestaque = caso.grupos.map(g => g.jogos.filter(j => j !== lido.destaque));
        expect(lido.grupos.map(g => g.jogos)).toEqual(semDestaque.filter(g => g.length));
        const contagens = [`Só com valor ${antigo.comValor}`, ...antigo.torneios.map(t => `${t.nome} ${t.n}`)];
        expect(lido.filtros).toEqual(lerJogos(previsoesDe(dia)).length > 1 ? contagens : []);
    });
}

test('filtros e ordenação', async ({ page, servidor }) => {
    await page.goto(servidor.url);
    const jogos = page.locator(`${painel} article`);
    const kpis = page.locator(`${painel} [data-teste=kpis] dd`);
    const filtro = (nome: string) => page.getByRole('group', { name: 'Filtrar jogos' }).getByRole('button', { name: nome });
    await expect(jogos).toHaveCount(20);
    await expect(page.locator(`${painel} section h2`).first()).toHaveText('Almaty Piso rápido · 5 jogos');
    await expect(page.locator(`${painel} section h2`).last()).toHaveText('Lyon Terra batida · 8 jogos, 1 em destaque');

    await filtro('Só com valor').click();
    await expect(filtro('Só com valor')).toHaveAttribute('aria-pressed', 'true');
    await expect(jogos).toHaveCount(11);
    await filtro('Brussels').click();
    await expect(jogos).toHaveCount(4);
    await expect(kpis).toHaveText(['4', '4', '53,7%', '+22,9%']);
    await filtro('Só com valor').click();
    await expect(jogos).toHaveCount(7);
    await filtro('Todos').click();
    await expect(jogos).toHaveCount(20);

    const antigo = previsoesEsperadas('2026-10-20');
    for (const [nome, ordem] of [['Maior confiança', 'conf'], ['Maior valor', 'value'], ['Por torneio', 'tourney']] as const) {
        await page.getByLabel('Ordenar').selectOption({ label: nome });
        const lido = await lerPrevisoes(page);
        const caso = antigo.casos.find(c => c.filtro.ordem === ordem && c.filtro.torneio === 'all' && !c.filtro.soValor)!;
        expect(lido.grupos.flatMap(g => g.jogos)).toEqual(caso.grupos.flatMap(g => g.jogos).filter(j => j !== lido.destaque));
    }
});

test('filtro sem resultados e limpar', async ({ page, servidor }) => {
    // Lyon fica sem nenhum jogo com valor
    await page.route('**/predictions.json', async rota => {
        const lista = previsoesDe('2026-10-20').map(m => (m.Torneio === 'Lyon' ? { ...m, 'Valor Aposta': 0 } : m));
        await rota.fulfill({ json: lista });
    });
    await page.goto(servidor.url);
    await page.getByRole('button', { name: 'Só com valor' }).click();
    await page.getByRole('button', { name: 'Lyon' }).click();
    await expect(page.getByRole('heading', { name: 'Nenhum jogo com este filtro' })).toBeVisible();
    await expect(page.getByText('Experimente outro torneio ou desligue o filtro “Só com valor”.')).toBeVisible();
    await expect(page.locator(`${painel} [data-teste=kpis] dd`)).toHaveText(['0', '0', '–', '–']);
    await verificarAspeto(page, 'previsoes-sem-resultados');
    await page.getByRole('button', { name: 'Limpar filtros' }).click();
    await expect(page.locator(`${painel} article`)).toHaveCount(20);
    await expect(page.getByRole('button', { name: 'Todos' })).toBeFocused();
});

test('com um jogo não há filtros e aparecem os últimos acertos', async ({ page, servidor }) => {
    servidor.usar({ dia: '2026-12-16' });
    await page.goto(servidor.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Previsões de 16 de dezembro');
    await expect(page.getByText('Ainda não há previsões mais recentes.')).toBeVisible();
    await expect(page.getByRole('article', { name: 'Jogo do dia' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Filtrar jogos' })).toHaveCount(0);
    const acertos = page.getByRole('region', { name: 'Como o modelo tem acertado' });
    await expect(acertos).toContainText('64,5%de acerto em 2\u00a0259 previsões avaliadas');
    await expect(acertos.getByRole('listitem')).toHaveCount(5);
    await expect(acertos.getByRole('listitem').first()).toHaveText('12/12Darwin Blanch vs Jan Kumstat75,6%✓ Acertou');
    await acertos.getByRole('link', { name: 'Ver histórico' }).click();
    await expect(page.getByRole('tab', { name: 'Histórico' })).toHaveAttribute('aria-selected', 'true');
});

test('com muitos jogos não se pedem os dados dos acertos', async ({ page, servidor }) => {
    const pedidos: string[] = [];
    page.on('request', r => pedidos.push(new URL(r.url()).pathname));
    await page.goto(servidor.url);
    await expect(page.locator(`${painel} article`)).toHaveCount(20);
    await page.waitForLoadState('networkidle');
    expect(pedidos.filter(p => p.endsWith('.json')).sort()).toEqual(['/predicts/predictions.json', '/predicts/status.json']);
});

test('sem os dados dos acertos, o resto da página aparece', async ({ page, servidor }) => {
    servidor.usar({ dia: '2026-12-16', avariado: ['analytics/track_record.json'] });
    const falha = page.waitForResponse('**/track_record.json');
    await page.goto(servidor.url);
    expect((await falha).status()).toBe(404);
    await expect(page.getByRole('article', { name: 'Jogo do dia' })).toBeVisible();
    await expect(page.getByText('Como o modelo tem acertado')).toHaveCount(0);
});

test('erro nas previsões e nova tentativa', async ({ page, servidor }) => {
    servidor.usar({ avariado: ['predicts/predictions.json'] });
    await page.goto(servidor.url);
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar as previsões.');
    await verificarAspeto(page, 'previsoes-erro');
    servidor.usar({ avariado: [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator(`${painel} article`)).toHaveCount(20);
});

test('sem status.json as previsões aparecem na mesma', async ({ page, servidor }) => {
    servidor.usar({ avariado: ['predicts/status.json'] });
    await page.goto(servidor.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Previsões do dia');
    await expect(page.locator(`${painel} article`)).toHaveCount(20);
});

test('dia sem jogos', async ({ page, servidor }) => {
    await page.clock.setFixedTime(new Date(2026, 10, 24, 12));
    servidor.usar({ dia: '2026-11-24' });
    await page.goto(servidor.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hoje não há jogos');
    await expect(page.getByText('Não há jogos de ténis disponíveis para 24/11/2026. As previsões voltam assim que houver jogos.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Receber aviso no Telegram' })).toHaveAttribute('href', 'https://t.me/+d6AKCEp2-9E2NTI0');
    await expect(page.getByRole('region', { name: 'Como o modelo tem acertado' })).toBeVisible();
    await verificarAspeto(page, 'previsoes-sem-jogos-1440');
    await page.setViewportSize({ width: 390, height: 844 });
    await verificarAspeto(page, 'previsoes-sem-jogos-390');
});

test('jogos que não foi possível ler não são apresentados como "sem jogos"', async ({ page, servidor }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 23, 23, 45));
    servidor.usar({ dia: '2026-11-24' }); // lista vazia
    const message = 'Não foi possível obter os jogos de 24/12/2026. As previsões ficam disponíveis assim que a informação voltar.';
    await page.route('**/status.json', rota => rota.fulfill({ json: { status: 'unavailable', message, date: '2026-12-24' } }));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(servidor.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ainda não temos os jogos de 24 de dezembro');
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText(/Não há jogos/)).toHaveCount(0);
    await verificarAspeto(page, 'previsoes-indisponiveis-390');
});

test('nomes compridos aparecem completos a 360 px', async ({ page, servidor }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.route('**/predictions.json', rota => rota.fulfill({
        json: previsoesDe('2026-10-20').slice(0, 2).map(m => ({ ...m, 'Jogador 1': 'Giovanni Mpetshi Perricard', 'Jogador 2': "Christopher O'Connell", 'Vencedor Previsto': 'Giovanni Mpetshi Perricard' })),
    }));
    await page.goto(servidor.url);
    await expect(page.getByText('Giovanni Mpetshi Perricard')).toHaveCount(2);
    await verificarAspeto(page, 'previsoes-nomes-360');
});

// nos dias reais, em mais de metade dos destaques o adversário tem menos de 20%
for (const largura of [1440, 1110, 1000, 390]) {
    test(`favorito muito forte a ${largura} px: o nome do adversário lê-se inteiro`, async ({ page, servidor }) => {
        const [base] = previsoesDe('2026-10-20');
        const jogos = (confiancas: number[], nomes: [string, string][]) => confiancas.flatMap((c, i) => {
            const [forte, fraco] = nomes[i % nomes.length]!;
            const comuns = { ...base!, 'Vencedor Previsto': forte, 'Confiança (%)': c, 'Valor Aposta': 0.1 };
            return [{ ...comuns, 'Jogador 1': forte, 'Jogador 2': fraco, 'Odd 1': 1.06, 'Odd 2': 19.3 }, { ...comuns, 'Jogador 1': fraco, 'Jogador 2': forte, 'Odd 1': 19.3, 'Odd 2': 1.06 }];
        });
        const nomes: [string, string][] = [['Carlos Alcaraz', 'Valentin Vacherot'], ['Alejandro Davidovich Fokina', "Christopher O'Connell"], ['Jannik Sinner', 'William Rejchtman Vinciguerra']];
        let lista = jogos([90], nomes);
        await page.route('**/predictions.json', rota => rota.fulfill({ json: lista }));
        await page.setViewportSize({ width: largura, height: 900 });
        // de 98% a 60%: o destaque de cada lado, sozinho e com mais jogos, e a lista
        for (const confianca of [98, 84, 76, 74, 60]) {
            for (const par of nomes) {
                for (const jogo of jogos([confianca], [par])) {
                    lista = [jogo];
                    await page.goto(servidor.url);
                    await expect(page.getByRole('article', { name: 'Jogo do dia' })).toBeVisible();
                    expect.soft(await defeitos(page), `${confianca}% ${jogo['Jogador 1']} sozinho`).toEqual([]);
                }
            }
        }
        lista = jogos([98, 93, 88, 84, 79, 75, 72, 68, 63, 55], nomes);
        await page.goto(servidor.url);
        await expect(page.getByRole('article', { name: 'Jogo em destaque' })).toBeVisible();
        await verificarAspeto(page, `previsoes-desequilibrado-${largura}`);
    });
}

test('sem odds não se diz que as odds não compensam', async ({ page, servidor }) => {
    await page.route('**/predictions.json', rota => rota.fulfill({
        json: previsoesDe('2026-12-16').map(m => ({ ...m, 'Odd 1': null, 'Odd 2': null, 'Valor Aposta': 0 })),
    }));
    await page.goto(servidor.url);
    await expect(page.locator(`${painel} [data-teste=aposta]`)).toHaveText('Sem apostaAinda não há odds');
});

for (const dia of ['2026-10-20', '2026-12-16'] as const) {
    for (const largura of [1440, 900, 390, 360]) {
        test(`aspeto de ${dia} a ${largura} px`, async ({ page, servidor }) => {
            servidor.usar({ dia });
            await page.setViewportSize({ width: largura, height: largura > 860 ? 900 : 844 });
            await page.goto(servidor.url);
            await page.locator(`${painel} article`).first().waitFor();
            const linhas = page.locator(`${painel} article [aria-expanded]`);
            if (await linhas.count()) await linhas.first().click();
            else await expect(page.getByRole('region', { name: 'Como o modelo tem acertado' })).toBeVisible();
            expect(filtrar(lerJogos(previsoesDe(dia)), { torneio: 'all', soValor: false, ordem: 'conf' }).length).toBe(await page.locator(`${painel} article`).count());
            await verificarAspeto(page, `previsoes-${dia}-${largura}`);
        });
    }
}
