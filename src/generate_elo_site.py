#!/usr/bin/env python3
"""Gera os dados de ELO do site a partir da BD do TennisMyLife.

- docs/data/top10_by_surface.json: os 10 jogadores ativos com mais ELO em cada superfície
  (tabela players, calculada por build_tml_db.py).
- docs/data/elo_trends.json: a evolução do ELO geral dos 5 melhores. A BD só guarda ELO por
  superfície, por isso o geral é calculado aqui, com o mesmo K dinâmico e as regras do match_policy.

Usage:
    python src/generate_elo_site.py --db datasets/tennis_tml.db [--dry-run]
    python src/generate_elo_site.py --repor gh-pages-prev/data   # só traz os dados publicados, se forem mais recentes
"""
import argparse
import json
import os
import shutil
import sqlite3
import sys
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from elo_calculator import INITIAL_ELO, level_k_multiplier, update_elo_dynamic
from match_policy import elo_k_multiplier, sort_matches

SUPERFICIES = ('hard', 'clay', 'grass')
DIAS_ATIVO = 365
# A BD começa em 2012 e todos partem de 1500: os dois primeiros anos só servem de arranque
INICIO_GRAFICO = '2014-01-01'
FICHEIROS = ('top10_by_surface.json', 'elo_trends.json')


def ler_jogos(conn: sqlite3.Connection) -> pd.DataFrame:
    jogos = pd.read_sql_query(
        'SELECT tourney_id, tourney_name, tourney_level, tourney_date, round, match_num, '
        'winner_name, loser_name, score FROM matches', conn
    )
    return sort_matches(jogos)


def elo_geral(jogos: pd.DataFrame) -> dict:
    """ELO único por jogador, em todas as superfícies: {nome: [(data, elo no fim desse dia), ...]}."""
    elo, n_jogos, historico = {}, {}, {}
    for jogo in jogos.itertuples(index=False):
        multiplicador = (elo_k_multiplier(jogo.score, jogo.tourney_name)
                         * level_k_multiplier(jogo.tourney_level, jogo.round))
        if multiplicador <= 0:
            continue
        nomes = (jogo.winner_name, jogo.loser_name)
        novos = update_elo_dynamic(*(elo.get(n, INITIAL_ELO) for n in nomes),
                                   *(n_jogos.get(n, 0) for n in nomes), multiplicador)[:2]
        dia = str(jogo.tourney_date)[:10]
        for nome, valor in zip(nomes, novos):
            elo[nome] = valor
            n_jogos[nome] = n_jogos.get(nome, 0) + 1
            pontos = historico.setdefault(nome, [])
            if pontos and pontos[-1][0] == dia:
                pontos.pop()
            pontos.append((dia, valor))
    return historico


def top10_por_superficie(conn: sqlite3.Connection, desde: str) -> dict:
    """Os 10 melhores de cada superfície, só com jogadores com jogos a partir de `desde`."""
    return {
        superficie: [
            {'name': nome, 'elo': round(elo, 2), 'player_id': player_id}
            for nome, elo, player_id in conn.execute(
                f'SELECT name, current_elo_{superficie}, player_id FROM players '
                f'WHERE last_match_date >= ? ORDER BY 2 DESC, name LIMIT 10', (desde,)
            )
        ]
        for superficie in SUPERFICIES
    }


def evolucao(historico: dict, desde: str, n: int = 5) -> dict:
    """Histórico dos `n` jogadores ativos com mais ELO geral, do primeiro para o último."""
    ativos = [nome for nome, pontos in historico.items() if pontos[-1][0] >= desde]
    melhores = sorted(ativos, key=lambda nome: -historico[nome][-1][1])[:n]
    return {
        nome: {
            'dates': [dia for dia, _ in historico[nome] if dia >= INICIO_GRAFICO],
            'elos': [round(valor, 2) for dia, valor in historico[nome] if dia >= INICIO_GRAFICO],
        }
        for nome in melhores
    }


def _gravar(caminho: Path, dados: dict) -> None:
    temporario = caminho.with_suffix('.tmp')
    temporario.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding='utf-8')
    temporario.replace(caminho)


def ultima_data(pasta: Path) -> str:
    """A data mais recente do elo_trends.json; '' se faltar algum ficheiro ou não se conseguir ler."""
    try:
        dados = [json.loads((pasta / nome).read_text(encoding='utf-8')) for nome in FICHEIROS]
        return max(serie['dates'][-1] for serie in dados[1].values())
    except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
        return ''


def repor(anterior: Path, destino: Path) -> bool:
    """Copia os dados já publicados para `destino`, só se forem mais recentes do que os de lá."""
    if ultima_data(anterior) <= ultima_data(destino):
        return False
    destino.mkdir(parents=True, exist_ok=True)
    for nome in FICHEIROS:
        shutil.copyfile(anterior / nome, destino / nome)
    return True


def build_parser():
    parser = argparse.ArgumentParser(description='Gera o Top 10 e a evolução do ELO do site')
    parser.add_argument('--db', default=os.getenv('DB_PATH', 'datasets/tennis_tml.db'))
    parser.add_argument('--output-dir', default='docs/data')
    parser.add_argument('--repor', metavar='PASTA', help='Só repõe os dados publicados nesta pasta, se forem mais recentes')
    parser.add_argument('--dry-run', action='store_true', help='Mostra o resultado sem escrever')
    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    if args.repor:
        reposto = repor(Path(args.repor), Path(args.output_dir))
        print('Repostos os dados de ELO publicados.' if reposto else 'Os dados de ELO publicados não são mais recentes: ficam os do repositório.')
        return 0
    if not os.path.exists(args.db):
        print(f'Erro: BD não encontrada: {args.db}')
        return 1
    conn = sqlite3.connect(args.db)
    try:
        jogos = ler_jogos(conn)
        if jogos.empty:
            print('Erro: A BD não tem jogos')
            return 1
        ultimo = str(jogos['tourney_date'].max())[:10]
        desde = (date.fromisoformat(ultimo) - timedelta(days=DIAS_ATIVO)).isoformat()
        top10 = top10_por_superficie(conn, desde)
        tendencias = evolucao(elo_geral(jogos), desde)
    finally:
        conn.close()

    print(f'Último jogo na BD: {ultimo}. Jogadores com jogos desde {desde}.')
    for superficie, jogadores in top10.items():
        resumo = ', '.join('{name} {elo:.0f}'.format(**jogador) for jogador in jogadores)
        print(f'  {superficie}: {resumo}')
    for nome, serie in tendencias.items():
        print(f"  ELO geral: {nome} {serie['elos'][-1]:.0f} ({len(serie['dates'])} datas até {serie['dates'][-1]})")

    if args.dry_run:
        print('Dry-run: nada foi escrito.')
        return 0
    destino = Path(args.output_dir)
    destino.mkdir(parents=True, exist_ok=True)
    for nome, dados in zip(FICHEIROS, (top10, tendencias)):
        _gravar(destino / nome, dados)
    print(f'Dados de ELO escritos em {destino}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
