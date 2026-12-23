import { describe, expect, test } from 'vitest';
import { comum, esperado } from '../../tests/referencia';
import type { DiaJson, EloJson, FaixaJson, GlobalJson, Piso, Top10Json } from '../dados/tipos';
import { manterUltimo, nomesDosMeses, porFaixa, porMes, seriesElo, top10 } from './estatisticas';

const dias = comum<DiaJson[]>('analytics/accuracy_by_date.json');
const faixas = comum<FaixaJson[]>('analytics/accuracy_by_confidence.json');
const top = comum<Top10Json>('data/top10_by_surface.json');
const elo = comum<EloJson>('data/elo_trends.json');
const antigo = esperado.estatisticas;

test('acerto por mês, igual ao site antigo', () => {
    const meses = porMes(dias);
    expect(meses.map(m => m.mes)).toEqual(antigo.porMes.rotulos);
    expect(meses.map(m => m.taxa)).toEqual(antigo.porMes.series[0]!.valores);
    expect(meses.at(-1)).toEqual({ mes: '2026-12', taxa: 100, n: 2 });
    expect(meses[2]).toEqual({ mes: '2026-03', taxa: 65.07, n: 146 });
    expect(meses.reduce((soma, m) => soma + m.n, 0)).toBe(comum<GlobalJson>('analytics/global_stats.json').total_predictions);
});

test('meses fora de ordem, sem previsões ou com data inválida', () => {
    const dia = (date: string, total_predictions: number, correct: number) => ({ date, total_predictions, correct });
    expect(porMes([dia('2026-02-01', 4, 1), dia('2026-01-05', 0, 0), dia('', 5, 5), dia('2026-02-09', 4, 2)])).toEqual([
        { mes: '2026-01', taxa: 0, n: 0 },
        { mes: '2026-02', taxa: 37.5, n: 8 },
    ]);
    expect(porMes([])).toEqual([]);
});

test('acerto por faixa de confiança, igual ao site antigo', () => {
    const linhas = porFaixa(faixas);
    expect(linhas.map(f => f.nome)).toEqual(['50–59%', '60–69%', '70–79%', '80–100%']);
    expect(linhas.map(f => f.taxa)).toEqual(antigo.porFaixa.series[0]!.valores);
    expect(porFaixa([...faixas].reverse())).toEqual(linhas); // a ordem do ficheiro não conta
    expect(linhas.map(f => [f.certas, f.total])).toEqual([[368, 681], [417, 662], [343, 501], [316, 395]]);
    expect(porFaixa([])).toEqual([]);
});

describe('top 10', () => {
    test.each(['hard', 'clay', 'grass'] satisfies Piso[])('%s igual ao site antigo', piso => {
        expect(top10(top, piso)).toEqual(antigo.top10[piso]);
    });
    test('a barra vai de 35% (o último) a 100% (o primeiro)', () => {
        expect(top10(top, 'hard')[0]).toEqual({ nome: 'Jannik Sinner', elo: '2282', largura: 100 });
        expect(top10(top, 'hard')[9]!.largura).toBe(35);
    });
    test('superfície sem dados e jogadores todos iguais', () => {
        expect(top10({}, 'clay')).toEqual([]);
        expect(top10({ clay: [{ name: 'A', elo: 1500, player_id: 1 }] }, 'clay')).toEqual([{ nome: 'A', elo: '1500', largura: 100 }]);
    });
});

test('evolução do ELO, igual ao site antigo', () => {
    const { datas, series, ultimaData } = seriesElo(elo);
    expect(datas).toHaveLength(628);
    expect(ultimaData).toBe('2026-04-05');
    expect(datas.map(d => d.split('-').reverse().join('/'))).toEqual(antigo.elo.rotulos);
    expect(series).toEqual(antigo.elo.series);
    expect(seriesElo({})).toEqual({ datas: [], series: [], ultimaData: '' });
});

test('entre jogos, o ELO mantém-se', () => {
    expect(manterUltimo([null, 1500, null, null, 1520, null])).toEqual([null, 1500, 1500, 1500, 1520, 1520]);
});

test('os meses levam o ano assim que há mais do que um', () => {
    expect(nomesDosMeses(['2026-11', '2026-12'])).toEqual(['nov', 'dez']);
    expect(nomesDosMeses(['2026-12', '2027-01'])).toEqual(['dez 26', 'jan 27']);
});
