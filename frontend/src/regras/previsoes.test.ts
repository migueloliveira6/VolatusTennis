import { describe, expect, test } from 'vitest';
import { normalizar } from '../../tests/normalizar';
import { DIAS_COM_JOGOS, esperado, previsoesDe, previsoesEsperadas, statusDe } from '../../tests/referencia';
import { cabecalhoDoDia, destaque, filtrar, grupos, kpisPrevisoes, lerJogos, mensagemSemJogos, torneios, type JogoVista } from './previsoes';

const chave = (j: JogoVista) => `${j.p1} | ${j.p2}`;

describe.each(DIAS_COM_JOGOS)('%s é igual ao site antigo', dia => {
    const jogos = lerJogos(previsoesDe(dia));
    const antigo = previsoesEsperadas(dia);

    test('todos os campos de cada jogo', () => {
        expect(jogos).toHaveLength(Object.keys(antigo.jogos).length);
        for (const j of jogos) {
            const a = antigo.jogos[chave(j)]!;
            expect({
                torneio: j.torneio, superficie: j.superficie.nome, odds: [j.odd1, j.odd2], probs: [j.prob1Texto, j.prob2Texto],
                vencedor: j.primeiroGanha ? 1 : 2, comValor: j.valor > 0, elo: j.elo, confrontos: j.confrontos,
                stake: j.valor > 0 ? `${j.stakeTexto} da banca` : 'Sem valor', roi: j.roiTexto, nota: j.nota,
            }).toEqual({
                ...a, superficie: normalizar(a.superficie), odds: a.odds.map(normalizar), probs: a.probs.map(normalizar),
                stake: normalizar(a.stake), roi: normalizar(a.roi), nota: normalizar(a.nota),
            });
        }
    });
    test('torneios e contagens dos filtros', () => {
        const [todos, ...resto] = antigo.torneios;
        expect(jogos).toHaveLength(Number(todos!.n));
        expect(filtrar(jogos, { torneio: 'all', soValor: true, ordem: 'conf' })).toHaveLength(Number(antigo.comValor));
        const nossos = torneios(jogos);
        expect(nossos.length > 1 ? nossos : []).toEqual(resto.map(t => ({ nome: t.nome, n: Number(t.n) })));
    });
    test.each(antigo.casos)('KPIs e ordem com $filtro.torneio, valor $filtro.soValor, $filtro.ordem', ({ filtro, kpis, grupos: esperados }) => {
        const lista = filtrar(jogos, filtro);
        expect(kpisPrevisoes(lista)).toEqual(Object.fromEntries(Object.entries(kpis).map(([k, v]) => [k, normalizar(v)])));
        expect(grupos(lista, filtro.ordem).map(g => ({ torneio: g.torneio, jogos: g.jogos.map(chave) }))).toEqual(esperados);
    });
});

const [jogo] = previsoesDe('2026-12-16');

test('o jogo de 16/12, com os textos exatos', () => {
    const [j] = lerJogos([jogo!]);
    expect(j!.nota).toBe('O modelo dá 62,5% a Paul, mas as odds de 1,78 implicam apenas 56%.');
    expect(j!.stakeTexto).toBe('3,6%');
});

test('vantagem abaixo do mínimo: o terceiro texto', () => {
    const [j] = lerJogos([{ ...jogo!, 'Valor Aposta': 0, 'ROI Esperado (%)': 0, 'Odd 2': 1.62 }]);
    expect(j!.nota).toBe('Porquê sem valor? A vantagem do modelo sobre as odds (0,8 p.p.) fica abaixo do mínimo para apostar.');
});

test('odds em falta não dão explicação nem erros', () => {
    const [j] = lerJogos([{ ...jogo!, 'Odd 1': null, 'Odd 2': '' }]);
    expect(j).toMatchObject({ odd1: '–', odd2: '–', implicita: null, nota: '' });
});

test('campos em falta', () => {
    const [j] = lerJogos([{ ...jogo!, 'Confiança (%)': null, 'ELO Diff': null, H2H: null, 'Valor Aposta': null, 'ROI Esperado (%)': null }]);
    expect(j).toMatchObject({ confianca: 0, elo: 'Igual', confrontos: '–', valor: 0, roiTexto: '0,0%' });
});

describe('jogo em destaque', () => {
    test('o de maior confiança entre os que têm valor', () => {
        expect(destaque(lerJogos(previsoesDe('2026-10-20')))!.p2).toBe('Sebastian Baez');
        expect(destaque(lerJogos(previsoesDe('2026-06-22')))!.p1).toBe('Clement Chidekh');
    });
    test('sem valor em nenhum, o de maior confiança', () => {
        const semValor = lerJogos(previsoesDe('2026-06-22')).filter(j => j.valor <= 0);
        expect(destaque(semValor)!.confianca).toBe(Math.max(...semValor.map(j => j.confianca)));
    });
    test('lista vazia', () => expect(destaque([])).toBeNull());
});

test('KPIs de uma lista vazia', () => {
    expect(kpisPrevisoes([])).toEqual({ jogos: '0', comValor: '0', confianca: '–', roi: '–' });
});

describe('título do dia', () => {
    const casos: [Parameters<typeof cabecalhoDoDia>, ReturnType<typeof cabecalhoDoDia>][] = [
        [[{ status: 'ready', date: '2026-12-16' }, false, '2026-12-23'], { titulo: 'Previsões de 16 de dezembro', aviso: 'Ainda não há previsões mais recentes.' }],
        [[{ status: 'ready', date: '2026-12-23' }, false, '2026-12-23'], { titulo: 'Previsões de 23 de dezembro', aviso: null }],
        [[{ status: 'ready', date: '2026-12-24' }, false, '2026-12-23'], { titulo: 'Previsões de 24 de dezembro', aviso: null }],
        [[{ status: 'ready' }, false, '2026-12-23'], { titulo: 'Previsões do dia', aviso: null }],
        [[{ status: 'no_matches', date: '2026-11-24' }, true, '2026-11-24'], { titulo: 'Hoje não há jogos', aviso: null }],
        [[{ status: 'no_matches', date: '2026-11-24' }, true, '2026-11-23'], { titulo: 'Não há jogos a 24 de novembro', aviso: null }],
        [[{ status: 'no_matches', date: '2026-11-24' }, true, '2026-12-23'], { titulo: 'Não há jogos a 24 de novembro', aviso: null }],
        [[{ status: 'ready' }, true, '2026-12-23'], { titulo: 'Hoje não há jogos', aviso: null }],
        [[{ status: 'unavailable', date: '2026-12-24' }, true, '2026-12-23'], { titulo: 'Ainda não temos os jogos de 24 de dezembro', aviso: null }],
        [[{ status: 'unavailable', date: '2026-12-24' }, true, '2026-12-24'], { titulo: 'Ainda não temos os jogos de hoje', aviso: null }],
    ];
    test.each(casos)('%j', (argumentos, resultado) => expect(cabecalhoDoDia(...argumentos)).toEqual(resultado));
});

test('mensagem sem jogos igual à do site antigo', () => {
    const { semJogos } = esperado.previsoes['2026-11-24'] as { semJogos: { texto: string } };
    expect(mensagemSemJogos(statusDe('2026-11-24'))).toBe(semJogos.texto);
    expect(mensagemSemJogos({ status: 'ready' })).toBe('Não há jogos de ténis disponíveis para hoje. As previsões voltam assim que houver jogos.');
});

test('quando não foi possível ler os jogos, não se diz que não há', () => {
    const message = 'Não foi possível obter os jogos de 24/12/2026. As previsões ficam disponíveis assim que a informação voltar.';
    expect(mensagemSemJogos({ status: 'unavailable', message })).toBe(message);
    expect(mensagemSemJogos({ status: 'unavailable' })).toBe('Não foi possível obter os jogos. As previsões ficam disponíveis assim que a informação voltar.');
});
