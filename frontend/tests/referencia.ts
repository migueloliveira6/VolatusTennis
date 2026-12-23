import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Piso, PrevisaoAvaliada, PrevisaoJson, StatusJson } from '../src/dados/tipos';
import type { FiltroHistorico } from '../src/regras/historico';

const ler = (caminho: string) => readFileSync(new URL(caminho, import.meta.url));
const json = <T>(caminho: string) => JSON.parse(ler(caminho).toString('utf8')) as T;

export interface JogoEsperado {
    torneio: string; superficie: string; odds: [string, string]; probs: [string, string]; vencedor: 1 | 2;
    comValor: boolean; elo: string; confrontos: string; stake: string; roi: string; nota: string;
}
export interface PrevisoesEsperadas {
    comValor: string;
    torneios: { nome: string; n: string }[];
    jogos: Record<string, JogoEsperado>;
    casos: {
        filtro: { torneio: string; soValor: boolean; ordem: 'tourney' | 'conf' | 'value' };
        kpis: { jogos: string; comValor: string; confianca: string; roi: string };
        grupos: { torneio: string | null; jogos: string[] }[];
    }[];
}

export interface CasoHistorico {
    filtro: FiltroHistorico;
    kpis: string[];
    contagem: string;
    primeiras: number;
    /** data, torneio · superfície, jogo, previsão, resultado, odd, stake, lucro */
    linhas: string[][];
    banca: { rotulos: string[]; series: number[][] } | null;
    calibracao: { rotulos: string[]; series: [(number | null)[], (number | null)[]] };
}

interface Grafico { rotulos: string[]; series: { nome: string; valores: (number | null)[] }[] }

/** O que o site antigo mostra com os dados congelados (gerado por scripts/esperado.mjs). */
export const esperado = json<{
    previsoes: Record<string, PrevisoesEsperadas | { semJogos: { titulo: string; texto: string } }>;
    historico: { torneios: string[]; superficies: string[]; casos: CasoHistorico[] };
    estatisticas: {
        kpis: Record<'accuracy' | 'total-preds' | 'correct' | 'wrong', string>;
        porMes: Grafico;
        porFaixa: Grafico;
        top10: Record<Piso, { nome: string; elo: string; largura: number }[]>;
        elo: Grafico;
    };
    estilos: {
        kpis: Record<string, string>;
        cartoes: { grupo: number; estilo: string; tamanho: string; caracteristicas: string[]; exemplos: string[] }[];
        distribuicao: { estilo: string; n: string; parte: string }[];
        tamanhos: Grafico;
        porEpoca: { rotulos: number[]; series: { nome: string; valores: number[] }[] };
        casos: Record<string, {
            resumo: { titulo: string; valor: string; nota: string }[];
            perfil: { rotulos: string[]; series: { nome: string; valores: number[] }[] };
            nuvem: { nome: string; n: number }[];
        }>;
    };
}>('./esperado.json');

export const DIAS_COM_JOGOS = ['2026-06-22', '2026-10-20', '2026-12-16'] as const;
export const previsoesEsperadas = (dia: string) => esperado.previsoes[dia] as PrevisoesEsperadas;
export const previsoesDe = (dia: string) => json<PrevisaoJson[]>(`./dados/dias/${dia}/predictions.json`);
export const statusDe = (dia: string) => json<StatusJson>(`./dados/dias/${dia}/status.json`);
export const comum = <T>(caminho: string): T => (caminho.endsWith('.gz')
    ? JSON.parse(gunzipSync(ler(`./dados/comum/${caminho}`)).toString('utf8')) as T
    : json<T>(`./dados/comum/${caminho}`));
export const historicoCompleto = () => comum<PrevisaoAvaliada[]>('analytics/track_record.json');
