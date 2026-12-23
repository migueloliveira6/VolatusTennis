// Regras do separador Estilos, iguais às do site anterior (docs/js/app.js).
// Cada registo dos dados é uma época de um jogador: um grupo tem épocas, não jogadores.
import type { EstilosJson } from '../dados/tipos';
import { percentagem, superficie, TRACO } from './formato';

const CARACTERISTICAS: Record<string, string> = {
    ace_rate: 'Ases',
    double_fault_rate: 'Duplas faltas',
    first_serve_in_pct: '1.º serviço dentro',
    first_serve_win_pct: 'Pontos ganhos com o 1.º serviço',
    second_serve_win_pct: 'Pontos ganhos com o 2.º serviço',
    service_hold_rate: 'Jogos de serviço ganhos',
    return_points_won_pct: 'Pontos ganhos na resposta',
    return_games_won_pct: 'Jogos ganhos na resposta',
    break_points_conversion_pct: 'Break points convertidos',
    tiebreak_frequency: 'Tie-breaks',
    average_match_length: 'Duração dos jogos',
    hard_win_rate: 'Vitórias em piso rápido',
    clay_win_rate: 'Vitórias em terra batida',
    service_aggression_score: 'Agressividade no serviço',
    return_aggression_score: 'Agressividade na resposta',
    serve_return_balance: 'Equilíbrio serviço e resposta',
    surface_diversity: 'Variedade de superfícies',
};

export const nomeCaracteristica = (original: string): string => CARACTERISTICAS[original] ?? original;

export const nomesJogadores = (dados: EstilosJson): string[] =>
    [...new Set(dados.players.map(j => j.player_name).filter(Boolean))].sort((a, b) => a.localeCompare(b));

const MAXIMO = 50;

export function procurar(nomes: string[], termo: string): string[] {
    const procurado = termo.trim().toLowerCase();
    return (procurado ? nomes.filter(n => n.toLowerCase().includes(procurado)) : nomes).slice(0, MAXIMO);
}

const SEM_NOME = 'Desconhecido';

export interface Grupo {
    id: number;
    nome: string;
    epocas: number;
    /** Percentagem do total de épocas. */
    parte: number;
    exemplos: string[];
    acima: string[];
    abaixo: string[];
    porEpoca: { ano: number; n: number }[];
}

/** O campo `representatives` é uma lista de Python em texto, com os nomes entre plicas ou aspas. */
function lerExemplos(texto: string): string[] {
    const nomes = [...String(texto || '').matchAll(/'player_name'\s*:\s*(?:'([^']+)'|"([^"]+)")/g)].map(m => (m[1] ?? m[2])!);
    return [...new Set(nomes)].slice(0, 4);
}

export function lerGrupos(dados: EstilosJson): Grupo[] {
    const anos = [...new Set(dados.season_trend.map(t => t.season))].sort((a, b) => a - b);
    const contagem = new Map(dados.season_trend.map(t => [`${t.cluster} ${t.season}`, t.count]));
    return [...dados.cluster_distribution].sort((a, b) => a.cluster - b.cluster).map(g => ({
        id: g.cluster,
        nome: g.style_label || SEM_NOME,
        epocas: g.size,
        parte: g.share_pct,
        exemplos: lerExemplos(g.representatives),
        acima: g.top_positive_features.slice(0, 4).map(nomeCaracteristica),
        abaixo: g.top_negative_features.slice(0, 3).map(nomeCaracteristica),
        porEpoca: anos.map(ano => ({ ano, n: contagem.get(`${g.cluster} ${ano}`) ?? 0 })),
    }));
}

export const distribuicao = (dados: EstilosJson) =>
    dados.style_distribution.map(e => ({ nome: e.style_label || SEM_NOME, epocas: e.count, parte: e.share_pct }));

const procurarJogador = (dados: EstilosJson, nome: string | null) => dados.players.find(j => j.player_name === nome);

export interface Ficha { nome: string; estilo: string; vitorias: string; superficie: string; temporadas: number; grupos: number[] }

export function ficha(dados: EstilosJson, nome: string): Ficha | null {
    const j = procurarJogador(dados, nome);
    if (!j) return null;
    return {
        nome: j.player_name,
        estilo: j.style_label || TRACO,
        vitorias: j.win_rate == null ? TRACO : percentagem(j.win_rate * 100),
        superficie: superficie(j.favorite_surface).nome,
        temporadas: j.seasons,
        grupos: j.clusters ?? [],
    };
}

/** O perfil é sempre o de um grupo: o do jogador escolhido ou, sem jogador, o primeiro. */
export function perfil(dados: EstilosJson, jogador: string | null): { titulo: string; linhas: { nome: string; valor: number }[] } {
    const grupo = procurarJogador(dados, jogador)?.dominant_cluster ?? dados.cluster_distribution[0]?.cluster ?? 0;
    const p = dados.radar_profiles[grupo];
    return {
        titulo: jogador ? `Perfil do grupo de ${jogador}` : `Perfil do grupo ${grupo}: ${p?.style_label || SEM_NOME}`,
        linhas: (p?.labels ?? []).map((nome, i) => ({ nome: nomeCaracteristica(nome), valor: p!.values[i] ?? 0 })),
    };
}

export interface Ponto { x: number; y: number; titulo: string; texto: string }

/** Os pontos do mapa, com os do jogador escolhido à parte. Vão por ordem de x: o Chart.js conta com isso (`parsing: false`). */
export function nuvem(dados: EstilosJson, jogador: string | null): { todos: Ponto[]; destacados: Ponto[] } {
    const todos: Ponto[] = [];
    const destacados: Ponto[] = [];
    for (const p of dados.scatter_points) {
        (p.player_name === jogador ? destacados : todos).push({
            x: Number(p.x) || 0,
            y: Number(p.y) || 0,
            titulo: `${p.player_name}, ${p.season}`,
            texto: `Grupo ${p.cluster}: ${p.style_label || SEM_NOME} · ${superficie(p.favorite_surface).nome}`,
        });
    }
    const porX = (a: Ponto, b: Ponto) => a.x - b.x;
    return { todos: todos.sort(porX), destacados: destacados.sort(porX) };
}
