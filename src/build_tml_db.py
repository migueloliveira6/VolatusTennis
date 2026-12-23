#!/usr/bin/env python3
"""Constrói a BD de jogos a partir do TennisMyLife (ATP, Challengers e qualifying).

Substitui o caminho antigo (scraping do TennisAbstract -> notebook de nomes -> update_from_csv).
Cada execução descarrega só os ficheiros que mudaram no TML (cache em datasets/tml/), volta a
construir a BD inteira num ficheiro temporário, calcula o ELO numa passagem (recompute_elo.recalcular_elo,
com a política de match_policy.py) e só no fim substitui a BD. Correr outra vez é seguro e apanha
os jogos novos e as correções que o TML tenha feito.

Esquema: o mesmo da BD anterior (db.load_matches_for_training não muda), mais
matches.winner_tml_id / loser_tml_id / indoor e players.tml_id. Os jogadores são identificados
pelo ID da ATP; o nome é o mais recente que o TML usa para esse ID.

Usage:
    python src/build_tml_db.py                       # datasets/tennis_tml.db, 2012 até ao ano atual
    python src/build_tml_db.py --dry-run             # só o relatório, não escreve a BD
    python src/build_tml_db.py --offline             # usa só a cache, sem pedidos ao TML
    python src/build_tml_db.py --db outra.db --start-year 2016
"""
import argparse
import logging
import os
import sqlite3
import sys
from datetime import date

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from match_policy import sort_matches
from recompute_elo import recalcular_elo
from tml_data import CACHE_DIR, ler_manifest, ficheiros_necessarios, jogos_tml, resumo

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger('build_tml_db')

DEFAULT_DB = os.path.join('datasets', 'tennis_tml.db')
DEFAULT_START_YEAR = 2012

SCHEMA = """
CREATE TABLE players (
    player_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    tml_id TEXT UNIQUE,
    current_elo_hard REAL DEFAULT 1500,
    current_elo_clay REAL DEFAULT 1500,
    current_elo_grass REAL DEFAULT 1500,
    current_elo_carpet REAL DEFAULT 1500,
    last_match_date DATE,
    total_matches INTEGER DEFAULT 0,
    total_wins INTEGER DEFAULT 0,
    total_losses INTEGER DEFAULT 0,
    atp_id INTEGER,
    hand TEXT,
    height_cm REAL,
    ioc TEXT
);
CREATE TABLE matches (
    match_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tourney_id TEXT,
    tourney_name TEXT,
    surface TEXT NOT NULL,
    draw_size INTEGER,
    tourney_level TEXT,
    tourney_date DATE NOT NULL,
    match_num INTEGER,
    round TEXT,
    best_of INTEGER,
    minutes INTEGER,
    indoor TEXT,
    winner_id INTEGER,
    winner_tml_id TEXT,
    winner_name TEXT NOT NULL,
    winner_seed TEXT,
    winner_entry TEXT,
    winner_hand TEXT,
    winner_ht REAL,
    winner_ioc TEXT,
    winner_age REAL,
    winner_rank INTEGER,
    winner_rank_points REAL,
    loser_id INTEGER,
    loser_tml_id TEXT,
    loser_name TEXT NOT NULL,
    loser_seed TEXT,
    loser_entry TEXT,
    loser_hand TEXT,
    loser_ht REAL,
    loser_ioc TEXT,
    loser_age REAL,
    loser_rank INTEGER,
    loser_rank_points REAL,
    score TEXT,
    w_ace INTEGER, w_df INTEGER, w_svpt INTEGER, w_1stIn INTEGER, w_1stWon INTEGER,
    w_2ndWon INTEGER, w_SvGms INTEGER, w_bpSaved INTEGER, w_bpFaced INTEGER,
    l_ace INTEGER, l_df INTEGER, l_svpt INTEGER, l_1stIn INTEGER, l_1stWon INTEGER,
    l_2ndWon INTEGER, l_SvGms INTEGER, l_bpSaved INTEGER, l_bpFaced INTEGER,
    tournament_type TEXT,
    DRW REAL,
    winner_elo_before REAL,
    loser_elo_before REAL,
    winner_elo_after REAL,
    loser_elo_after REAL,
    k_factor_used REAL,
    temporal_factor REAL,
    effective_k_factor REAL,
    result_type TEXT,
    counts_for_elo INTEGER,
    training_target INTEGER,
    elo_k_multiplier REAL
);
CREATE INDEX idx_winner_name ON matches(winner_name);
CREATE INDEX idx_loser_name ON matches(loser_name);
CREATE INDEX idx_winner_tml_id ON matches(winner_tml_id);
CREATE INDEX idx_loser_tml_id ON matches(loser_tml_id);
CREATE INDEX idx_date ON matches(tourney_date);
CREATE INDEX idx_surface ON matches(surface);
CREATE INDEX idx_tourney ON matches(tourney_name);
CREATE INDEX idx_round ON matches(round);
-- versão (mtime no TML) de cada ficheiro usado; check_finished_games.py compara com o TML
CREATE TABLE tml_ficheiros (nome TEXT PRIMARY KEY, mtime TEXT);
"""
CHAVE_SQL = "tourney_id || '|' || round || '|' || winner_tml_id || '|' || loser_tml_id"


def _jogadores(jogos: pd.DataFrame) -> pd.DataFrame:
    """Uma linha por jogador (ID TML), com os dados do jogo mais recente."""
    lados = []
    for lado in ('winner', 'loser'):
        lados.append(jogos[['tourney_date', f'{lado}_tml_id', f'{lado}_name', f'{lado}_hand',
                            f'{lado}_ht', f'{lado}_ioc']]
                     .set_axis(['data', 'tml_id', 'name', 'hand', 'height_cm', 'ioc'], axis=1))
    todos = pd.concat(lados).sort_values('data', kind='mergesort')
    return todos.groupby('tml_id', as_index=False).last().drop(columns='data')


def ficheiros_da_bd(db_path: str) -> dict:
    """{ficheiro TML: mtime} com que a BD foi construída ({} se a BD não existe ou é antiga)."""
    if not os.path.exists(db_path):
        return {}
    with sqlite3.connect(db_path) as conn:
        try:
            return dict(conn.execute('SELECT nome, mtime FROM tml_ficheiros').fetchall())
        except sqlite3.OperationalError:
            return {}


def chaves_da_bd(db_path: str) -> set:
    """Chaves (torneio|ronda|vencedor|perdedor) dos jogos na BD."""
    if not os.path.exists(db_path):
        return set()
    with sqlite3.connect(db_path) as conn:
        return {r[0] for r in conn.execute(f'SELECT {CHAVE_SQL} FROM matches')}


def construir(jogos: pd.DataFrame, db_path: str, ficheiros: dict | None = None) -> dict:
    """Escreve a BD num ficheiro temporário, calcula o ELO e só depois substitui `db_path`.

    `ficheiros` ({nome: mtime}) fica na tabela tml_ficheiros, para saber depois o que mudou no TML.
    """
    tmp = db_path + '.tmp'
    if os.path.exists(tmp):
        os.remove(tmp)
    os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)

    conn = sqlite3.connect(tmp)
    try:
        conn.executescript(SCHEMA)
        ordenados = sort_matches(jogos)
        ordenados.to_sql('matches', conn, if_exists='append', index=False)
        _jogadores(jogos).to_sql('players', conn, if_exists='append', index=False)

        estatisticas = recalcular_elo(conn)
        conn.executemany('INSERT INTO tml_ficheiros (nome, mtime) VALUES (?, ?)',
                         sorted((ficheiros or {}).items()))

        conn.execute("""
            UPDATE players SET
              total_wins = (SELECT COUNT(*) FROM matches WHERE winner_tml_id = players.tml_id AND counts_for_elo = 1),
              total_losses = (SELECT COUNT(*) FROM matches WHERE loser_tml_id = players.tml_id AND counts_for_elo = 1)
        """)
        conn.execute('UPDATE players SET total_matches = total_wins + total_losses')
        conn.commit()
        estatisticas['players'] = conn.execute('SELECT COUNT(*) FROM players').fetchone()[0]
        estatisticas['last_date'] = conn.execute('SELECT MAX(tourney_date) FROM matches').fetchone()[0]
    finally:
        conn.close()

    os.replace(tmp, db_path)
    return estatisticas


def build_parser():
    parser = argparse.ArgumentParser(description='Constrói a BD de jogos a partir do TennisMyLife')
    parser.add_argument('--db', default=DEFAULT_DB, help=f'BD de saída (default: {DEFAULT_DB})')
    parser.add_argument('--start-year', type=int, default=DEFAULT_START_YEAR)
    parser.add_argument('--end-year', type=int, default=date.today().year)
    parser.add_argument('--cache-dir', default=CACHE_DIR)
    parser.add_argument('--offline', action='store_true', help='Usar só os CSV em cache')
    parser.add_argument('--dry-run', action='store_true', help='Só o relatório; não escreve a BD')
    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    jogos = jogos_tml(args.start_year, args.end_year, cache_dir=args.cache_dir, offline=args.offline)
    if jogos.empty:
        logger.error('Sem jogos do TML (cache vazia ou erro de rede)')
        return 1

    print('\nJogos por ano e tipo:')
    print('\n'.join(resumo(jogos)))
    renomeados = sorted({n for n in pd.concat([jogos.winner_name, jogos.loser_name]) if n.endswith(')')})
    print(f"\nJogadores: {pd.concat([jogos.winner_tml_id, jogos.loser_tml_id]).nunique()} "
          f"| nomes repetidos desambiguados com o ID: {len(renomeados)} {renomeados[:10]}")
    print(f"Último jogo: {jogos.tourney_date.max()}")
    if args.dry_run:
        return 0

    manifest = ler_manifest(args.cache_dir)
    usados = {n: manifest[n] for n in ficheiros_necessarios(args.start_year, args.end_year) if n in manifest}
    estatisticas = construir(jogos, args.db, usados)
    print(f'\n✅ BD construída em {args.db}')
    for chave, valor in estatisticas.items():
        print(f'   {chave}: {valor}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
