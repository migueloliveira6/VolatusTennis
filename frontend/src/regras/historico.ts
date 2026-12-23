// Regras do separador Histórico, iguais às do site anterior (docs/js/app.js).
import type { PrevisaoAvaliada } from '../dados/tipos';
import { comSinal, dataCompleta, numero, percentagem, superficie, TRACO } from './formato';

export const TODOS = 'all';
export interface FiltroHistorico {
    periodo: typeof TODOS | 30 | 90;
    torneio: string;
    superficie: string;
    confMin: 0 | 60 | 70 | 80;
    jogador: string;
    soApostas: boolean;
}
export const SEM_FILTROS: FiltroHistorico = { periodo: TODOS, torneio: TODOS, superficie: TODOS, confMin: 0, jogador: '', soApostas: false };

const UM_DIA = 86_400_000;

export function filtrarHistorico(linhas: PrevisaoAvaliada[], f: FiltroHistorico): PrevisaoAvaliada[] {
    const jogador = f.jogador.trim().toLowerCase();
    // "Últimos N dias" contam a partir da última previsão avaliada: os dados podem não ser de hoje
    const ultima = linhas.reduce((maior, p) => (p.date > maior ? p.date : maior), '');
    const corte = f.periodo === TODOS || !ultima ? '' : new Date(Date.parse(ultima) - f.periodo * UM_DIA).toISOString().slice(0, 10);
    return linhas.filter(p =>
        (!corte || p.date > corte)
        && (f.torneio === TODOS || p.tourney === f.torneio)
        && (f.superficie === TODOS || p.surface === f.superficie)
        && (Number(p.conf) || 0) >= f.confMin
        && (!f.soApostas || p.stake > 0)
        && (!jogador || `${p.p1} ${p.p2}`.toLowerCase().includes(jogador)));
}

const compararDatas = (a: PrevisaoAvaliada, b: PrevisaoAvaliada) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** Da mais recente para a mais antiga; no mesmo dia, pela ordem do ficheiro. */
export const porData = (linhas: PrevisaoAvaliada[]) => [...linhas].sort((a, b) => compararDatas(b, a));

export interface Resumo {
    total: number;
    certas: number;
    apostas: number;
    /** Frações da banca. */
    apostado: number;
    lucro: number;
    roi: number | null;
    /** Maior distância entre um pico da banca e um ponto seguinte. */
    maiorQueda: number;
    /** Lucro acumulado no fim de cada dia com apostas. */
    curva: [data: string, acumulado: number][];
}

export function resumo(linhas: PrevisaoAvaliada[]): Resumo {
    const apostas = linhas.filter(p => p.stake > 0).sort(compararDatas);
    const apostado = apostas.reduce((soma, p) => soma + p.stake, 0);
    let lucro = 0;
    let pico = 0;
    let maiorQueda = 0;
    const curva = new Map<string, number>();
    for (const p of apostas) {
        lucro += Number(p.profit) || 0;
        pico = Math.max(pico, lucro);
        maiorQueda = Math.max(maiorQueda, pico - lucro);
        curva.set(p.date, lucro);
    }
    return {
        total: linhas.length,
        certas: linhas.filter(p => p.correct).length,
        apostas: apostas.length,
        apostado, lucro, maiorQueda,
        roi: apostado > 0 ? lucro / apostado : null,
        curva: [...curva],
    };
}

type Tom = 'ganho' | 'perda' | undefined;
const tomDe = (valor: number): Tom => (valor > 0 ? 'ganho' : valor < 0 ? 'perda' : undefined);

export function kpisHistorico(r: Resumo): { rotulo: string; valor: string; tom?: Tom }[] {
    return [
        { rotulo: 'Previsões avaliadas', valor: String(r.total) },
        { rotulo: 'Taxa de acerto', valor: r.total ? percentagem((r.certas / r.total) * 100) : TRACO },
        { rotulo: 'Apostas com valor', valor: String(r.apostas) },
        { rotulo: 'ROI das apostas', valor: r.roi === null ? TRACO : comSinal(r.roi * 100), tom: tomDe(r.roi ?? 0) },
        { rotulo: 'Lucro (% da banca)', valor: r.apostas ? comSinal(r.lucro * 100, 2) : TRACO, tom: tomDe(r.lucro) },
        { rotulo: 'Maior queda da banca', valor: r.apostas ? comSinal(-r.maiorQueda * 100, 2) : TRACO },
    ];
}

const FAIXAS = [[50, 60], [60, 70], [70, 80], [80, 90], [90, 101]] as const;
export interface Faixa { nome: string; n: number; previsto: number | null; real: number | null }

/** Em cada faixa de confiança, o que o modelo previa e o que aconteceu. */
export function calibracao(linhas: PrevisaoAvaliada[]): Faixa[] {
    return FAIXAS.map(([de, ate]) => {
        const nela = linhas.filter(p => p.conf >= de && p.conf < ate);
        const n = nela.length;
        return {
            nome: `${de}–${Math.min(ate, 100)}%`,
            n,
            previsto: n ? nela.reduce((soma, p) => soma + p.conf, 0) / n : null,
            real: n ? (nela.filter(p => p.correct).length / n) * 100 : null,
        };
    });
}

export function opcoes(linhas: PrevisaoAvaliada[], campo: 'tourney' | 'surface'): string[] {
    return [...new Set(linhas.map(p => p[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Uma previsão avaliada, pronta a mostrar. */
export function verLinha(p: PrevisaoAvaliada) {
    const apostou = p.stake > 0;
    const lucro = Number(p.profit) || 0;
    const tom: Tom = !apostou ? undefined : lucro > 0 ? 'ganho' : 'perda';
    return {
        data: dataCompleta(p.date),
        onde: [p.tourney, p.surface && superficie(p.surface).nome].filter(Boolean).join(' · '),
        jogo: `${p.p1} vs ${p.p2}`,
        previsao: p.conf ? `${p.pick} (${percentagem(Number(p.conf))})` : p.pick,
        certo: p.correct,
        resultado: p.correct ? '✓ Acertou' : '✗ Falhou',
        parciais: p.score ?? '',
        odd: p.odd ? numero(Number(p.odd), 2) : TRACO,
        stake: apostou ? percentagem(p.stake * 100) : TRACO,
        lucro: apostou ? comSinal(lucro * 100, 2) : TRACO,
        tom,
    };
}
