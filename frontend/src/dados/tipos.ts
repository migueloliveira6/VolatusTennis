// Os JSON publicados pela pipeline, com os nomes de campo originais.

export interface PrevisaoJson {
    Torneio: string;
    'Superfície': string;
    'Jogador 1': string;
    'Jogador 2': string;
    'Odd 1': number | string | null;
    'Odd 2': number | string | null;
    'Vencedor Previsto': string;
    'Confiança (%)': number | null;
    'ELO Diff': number | null;
    H2H: string | null;
    'Valor Aposta': number | null;
    'ROI Esperado (%)': number | null;
}

export interface StatusJson { status: string; message?: string; date?: string }

export interface PrevisaoAvaliada {
    date: string;
    tourney: string;
    surface: string;
    p1: string;
    p2: string;
    pick: string;
    winner: string;
    score: string | null;
    conf: number;
    correct: boolean;
    odd: number | null;
    stake: number;
    profit: number;
}

export interface GlobalJson { total_predictions: number; correct: number; wrong: number; accuracy: number }
export interface DiaJson { date: string; total_predictions: number; correct: number }
export interface FaixaJson { confidence_range: string; total_predictions: number; correct: number; accuracy: number }

export type Piso = 'hard' | 'clay' | 'grass';
export type Top10Json = Partial<Record<Piso, { name: string; elo: number; player_id: number }[]>>;
export type EloJson = Record<string, { dates: string[]; elos: number[] }>;

export interface GrupoJson {
    cluster: number;
    size: number;
    share_pct: number;
    style_label: string;
    top_positive_features: string[];
    top_negative_features: string[];
    representatives: string;
}
export interface JogadorJson {
    player_name: string;
    rows: number;
    seasons: number;
    style_label: string;
    dominant_cluster: number;
    clusters: number[];
    favorite_surface: string;
    win_rate: number | null;
}
export interface PontoJson {
    x: number;
    y: number;
    player_name: string;
    season: number;
    cluster: number;
    style_label: string;
    favorite_surface: string;
}
export interface EstilosJson {
    source_rows: number;
    unique_players: number;
    seasons: number;
    cluster_count: number;
    best_method: string;
    best_parameters: { n_clusters?: number };
    best_metrics: { silhouette?: number };
    top_style: string;
    largest_cluster: { size: number; share_pct: number };
    cluster_distribution: GrupoJson[];
    style_distribution: { style_label: string; count: number; share_pct: number }[];
    players: JogadorJson[];
    scatter_points: PontoJson[];
    season_trend: { season: number; cluster: number; count: number }[];
    radar_profiles: Record<string, { labels: string[]; values: number[]; style_label: string }>;
}
