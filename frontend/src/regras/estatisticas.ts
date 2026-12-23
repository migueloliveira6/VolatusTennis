// Regras do separador Estatísticas, iguais às do site anterior (docs/js/app.js).
import type { DiaJson, EloJson, FaixaJson, Piso, Top10Json } from '../dados/tipos';

export interface Mes { mes: string; taxa: number; n: number }

/** Junta os dias de cada mês (AAAA-MM), do mais antigo para o mais recente. */
export function porMes(dias: DiaJson[]): Mes[] {
    const meses = new Map<string, { certas: number; n: number }>();
    for (const dia of dias) {
        const mes = String(dia.date || '').slice(0, 7);
        if (mes.length !== 7) continue;
        const soma = meses.get(mes) ?? { certas: 0, n: 0 };
        soma.certas += Number(dia.correct) || 0;
        soma.n += Number(dia.total_predictions) || 0;
        meses.set(mes, soma);
    }
    return [...meses.keys()].sort().map(mes => {
        const { certas, n } = meses.get(mes)!;
        return { mes, taxa: n > 0 ? Number(((certas / n) * 100).toFixed(2)) : 0, n };
    });
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "dez", ou "dez 26" quando a lista passa de um ano para o outro. */
export function nomesDosMeses(meses: string[]): string[] {
    const variosAnos = new Set(meses.map(m => m.slice(0, 4))).size > 1;
    return meses.map(m => `${MESES[Number(m.slice(5)) - 1]}${variosAnos ? ` ${m.slice(2, 4)}` : ''}`);
}

export interface AcertoDaFaixa { nome: string; taxa: number; certas: number; total: number }

export function porFaixa(faixas: FaixaJson[]): AcertoDaFaixa[] {
    return faixas
        .map(f => ({
            nome: String(f.confidence_range).replace('-', '–'),
            taxa: Number(f.accuracy) || 0,
            certas: f.correct || 0,
            total: f.total_predictions || 0,
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
}

export interface Classificado { nome: string; elo: string; largura: number }

/** A barra mostra a posição entre o último (35%) e o primeiro (100%) da lista. */
export function top10(dados: Top10Json, piso: Piso): Classificado[] {
    const jogadores = dados[piso] ?? [];
    const elos = jogadores.map(j => Number(j.elo) || 0);
    const max = Math.max(...elos);
    const min = Math.min(...elos);
    return jogadores.map((j, i) => ({
        nome: j.name,
        elo: elos[i]!.toFixed(0),
        largura: max > min ? Math.round(35 + 65 * ((elos[i]! - min) / (max - min))) : 100,
    }));
}

export interface SerieElo { nome: string; valores: (number | null)[] }

/** Todos os jogadores nas mesmas datas; null nos dias em que não jogaram. */
export function seriesElo(dados: EloJson): { datas: string[]; series: SerieElo[]; ultimaData: string } {
    const jogadores = Object.entries(dados).filter(([, j]) => j.dates && j.elos);
    const datas = [...new Set(jogadores.flatMap(([, j]) => j.dates))].sort();
    const series = jogadores.map(([nome, j]) => {
        const porData = new Map(j.dates.map((data, i) => [data, j.elos[i]]));
        return { nome, valores: datas.map(data => porData.get(data) || null) };
    });
    return { datas, series, ultimaData: datas.at(-1) ?? '' };
}

/** O ELO só muda quando se joga: nos outros dias vale o anterior. */
export function manterUltimo(valores: (number | null)[]): (number | null)[] {
    let ultimo: number | null = null;
    return valores.map(v => (ultimo = v ?? ultimo));
}
