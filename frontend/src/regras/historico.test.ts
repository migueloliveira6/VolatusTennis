import { describe, expect, test } from 'vitest';
import { normalizar } from '../../tests/normalizar';
import { esperado, historicoCompleto } from '../../tests/referencia';
import { calibracao, filtrarHistorico, kpisHistorico, opcoes, porData, resumo, SEM_FILTROS, verLinha } from './historico';

const historico = historicoCompleto();
const { casos, torneios, superficies } = esperado.historico;

describe.each(casos)('igual ao site antigo: $filtro', caso => {
    const linhas = filtrarHistorico(historico, caso.filtro);

    test('KPIs', () => expect(kpisHistorico(resumo(linhas)).map(k => k.valor)).toEqual(caso.kpis.map(normalizar)));
    test('linhas, pela mesma ordem', () => {
        expect(porData(linhas).map(verLinha).map(l => [l.data, l.jogo, l.previsao, l.odd, l.stake, l.lucro])).toEqual(
            caso.linhas.map(([data, , jogo, previsao, , odd, stake, lucro]) => [data, jogo, previsao, odd, stake, lucro].map(c => normalizar(c!))),
        );
        expect(porData(linhas).map(verLinha).map(l => [l.resultado, l.parciais].filter(Boolean).join(' · '))).toEqual(caso.linhas.map(l => l[4]));
        expect(porData(linhas).map(verLinha).map(l => l.onde)).toEqual(caso.linhas.map(l => l[1]!.split(' · ').map(normalizar).join(' · ')));
    });
    test('curva da banca', () => {
        const { curva } = resumo(linhas);
        expect(curva.map(([data]) => data.split('-').reverse().join('/'))).toEqual(caso.banca?.rotulos ?? []);
        expect(curva.map(([, v]) => Number((v * 100).toFixed(2)))).toEqual(caso.banca?.series[0] ?? []);
    });
    test('calibração', () => {
        const faixas = calibracao(linhas);
        expect(faixas.map(f => `${f.nome} (${f.n})`)).toEqual(caso.calibracao.rotulos);
        expect([faixas.map(f => f.previsto), faixas.map(f => f.real)]).toEqual(caso.calibracao.series);
    });
});

test('valores exatos com tudo', () => {
    const antes = structuredClone(historico);
    const s = resumo(historico);
    expect([s.total, s.certas, s.apostas]).toEqual([64, 49, 19]);
    expect(s.lucro).toBeCloseTo(0.5583, 6);
    expect(s.roi).toBeCloseTo(0.623033, 6);
    expect(s.maiorQueda).toBeCloseTo(0.092, 6);
    expect(s.curva).toHaveLength(12);
    expect(calibracao(historico).map(f => f.n)).toEqual([23, 18, 13, 6, 4]);
    expect(filtrarHistorico(historico, { ...SEM_FILTROS, periodo: 30 })).toHaveLength(16);
    porData(historico);
    expect(historico).toEqual(antes); // nada mexe na lista recebida
});

test('lista vazia', () => {
    expect(resumo([])).toMatchObject({ total: 0, roi: null, maiorQueda: 0, curva: [] });
    expect(filtrarHistorico([], { ...SEM_FILTROS, periodo: 30 })).toEqual([]);
});

test('a pesquisa ignora maiúsculas e espaços à volta', () => {
    expect(filtrarHistorico(historico, { ...SEM_FILTROS, jogador: '  ALCARAZ ' })).toHaveLength(6);
});

test('opções dos filtros', () => {
    expect(opcoes(historico, 'tourney')).toEqual(torneios);
    expect(opcoes(historico, 'surface')).toEqual(superficies);
});

test('cor do lucro: perda também quando a aposta rende zero, como no site antigo', () => {
    const [aposta] = historico.filter(p => p.stake > 0);
    expect(verLinha({ ...aposta!, profit: 0.1 }).tom).toBe('ganho');
    expect(verLinha({ ...aposta!, profit: -0.1 }).tom).toBe('perda');
    expect(verLinha({ ...aposta!, stake: 0 })).toMatchObject({ stake: '–', lucro: '–', tom: undefined });
    expect(verLinha({ ...aposta!, odd: null, score: null })).toMatchObject({ odd: '–', parciais: '' });
});
