"""TennisMyLife: conversão para o esquema da BD e construção da BD (sem rede)."""
import sqlite3

import pandas as pd

import build_tml_db
import tml_data

CABECALHO = ('tourney_id,tourney_name,surface,draw_size,tourney_level,indoor,tourney_date,match_num,'
             'winner_id,winner_seed,winner_entry,winner_name,winner_hand,winner_ht,winner_ioc,winner_age,'
             'winner_rank,winner_rank_points,loser_id,loser_seed,loser_entry,loser_name,loser_hand,loser_ht,'
             'loser_ioc,loser_age,loser_rank,loser_rank_points,score,best_of,round,minutes,'
             'w_ace,w_df,w_svpt,w_1stIn,w_1stWon,w_2ndWon,w_SvGms,w_bpSaved,w_bpFaced,'
             'l_ace,l_df,l_svpt,l_1stIn,l_1stWon,l_2ndWon,l_SvGms,l_bpSaved,l_bpFaced')


def _linha(tid, nome, nivel, data, n, wid, wnome, lid, lnome, score='6-4 6-4', ronda='R32', surface='Hard'):
    stats = ','.join(['5'] * 18)
    return (f'{tid},{nome},{surface},32,{nivel},I,{data},{n},{wid},,,{wnome},R,188,ITA,24.5,10,3000,'
            f'{lid},,,{lnome},R,185,USA,25.1,20,1500,{score},3,{ronda},90,{stats}')


def _csv(tmp_path, nome, linhas):
    caminho = tmp_path / nome
    caminho.write_text(CABECALHO + '\n' + '\n'.join(linhas) + '\n', encoding='utf-8')
    return str(caminho)


def _fontes(tmp_path):
    atp = _csv(tmp_path, '2016.csv', [
        _linha('2016-0416', 'Rome', 'M', 20160509, 1, 'S0AG', 'Jannik Sinner', 'F324', 'Roger Federer', surface='Clay'),
        _linha('2016-0322', 'Geneva', '250', 20160516, 2, 'A0E2', 'Carlos Alcaraz', 'S0AG', 'Jannik Sinner'),
        _linha('2016-0322', 'Geneva', '250', 20160516, 3, 'F324', 'Roger Federer', 'A0E2', 'Carlos Alcaraz',
               score='W/O', ronda='SF'),
        _linha('2016-9999', 'Laver Cup', 'A', 20160920, 4, 'S0AG', 'Jannik Sinner', 'A0E2', 'Carlos Alcaraz'),
    ])
    ch = _csv(tmp_path, '2016_challenger.csv', [
        _linha('2016-6001', 'Braga', 'C', 20160502, 1, 'M0EJ', 'Lorenzo Musetti', 'Z355', 'Alexander Zverev',
               score='6-3 2-1 RET', surface='Clay'),
    ])
    quali = _csv(tmp_path, '2016_atp_quali.csv', [
        _linha('2016-0322', 'Geneva', '250', 20160514, 1, 'Z355', 'Alexander Zverev', 'M0EJ', 'Lorenzo Musetti', ronda='Q1'),
    ])
    # a semana em curso repete um jogo do ficheiro do ano e traz um novo; e o ID A0E2 mudou de nome
    ongoing = _csv(tmp_path, 'ongoing_tourneys.csv', [
        _linha('2016-0322', 'Geneva', '250', 20160516, 2, 'A0E2', 'Carlos Alcaraz', 'S0AG', 'Jannik Sinner'),
        _linha('2016-0500', 'Halle', '500', 20161003, 1, 'A0E2', 'Carlos Alcaraz Garfia', 'Z355', 'Alexander Zverev',
               surface='Grass'),
    ])
    caminhos = {'2016.csv': atp, '2016_challenger.csv': ch, 'atp_quali/2016_atp_quali.csv': quali,
                'ongoing_tourneys.csv': ongoing}
    origens = tml_data.ficheiros_necessarios(2016, 2016)
    return caminhos, origens


def test_conversion_levels_types_dates_and_ids(tmp_path):
    caminhos, origens = _fontes(tmp_path)
    jogos = tml_data.carregar_jogos(caminhos, origens, 2016)

    assert len(jogos) == 7                      # o jogo repetido do 'ongoing' sai
    por_torneio = jogos.groupby('tourney_name').agg(nivel=('tourney_level', 'first'), tipo=('tournament_type', 'first'))
    assert por_torneio.loc['Rome'].tolist() == ['M', 'ATP']
    assert por_torneio.loc['Halle'].tolist() == ['A', 'ATP']          # 500 -> A
    assert por_torneio.loc['Braga'].tolist() == ['C', 'CHALLENGER']
    quali = jogos[jogos['round'] == 'Q1'].iloc[0]
    assert (quali.tourney_level, quali.tournament_type) == ('A', 'CHALLENGER')   # como no Sackmann
    assert jogos['tourney_date'].str.match(r'\d{4}-\d{2}-\d{2}$').all()
    assert set(jogos['winner_tml_id']) >= {'S0AG', 'A0E2'}


def test_canonical_names_use_latest_name_and_disambiguate():
    jogos = pd.DataFrame({
        'tourney_date': ['2016-01-01', '2016-06-01', '2016-03-01'],
        'winner_tml_id': ['A0E2', 'A0E2', 'X1'], 'winner_name': ['Carlos Alcaraz', 'Carlos Alcaraz Garfia', 'David Warren'],
        'loser_tml_id': ['X2', 'X3', 'X4'], 'loser_name': ['David Warren', 'Ben Shelton', 'Tom Paul'],
    })
    nomes = tml_data.nomes_canonicos(jogos)
    assert nomes['A0E2'] == 'Carlos Alcaraz Garfia'
    # dois IDs com o mesmo nome: o que jogou por último fica com o nome simples
    assert {nomes['X1'], nomes['X2']} == {'David Warren', 'David Warren (X2)'}


def test_build_database_schema_policy_and_elo(tmp_path):
    caminhos, origens = _fontes(tmp_path)
    jogos = tml_data.carregar_jogos(caminhos, origens, 2016)
    jogos = tml_data.aplicar_nomes(jogos, tml_data.nomes_canonicos(jogos))
    db = str(tmp_path / 'tml.db')

    stats = build_tml_db.construir(jogos, db)
    assert stats['matches'] == 7 and stats['walkover'] == 1 and stats['exhibition'] == 1

    conn = sqlite3.connect(db)
    linhas = pd.read_sql('SELECT tourney_name, round, winner_name, counts_for_elo, training_target, '
                         'winner_elo_before, winner_elo_after FROM matches ORDER BY match_id', conn)
    # ordem cronológica: Braga (2/5) antes do qualifying de Genebra (14/5) e de Roma (9/5) ...
    assert linhas['tourney_name'].tolist()[:2] == ['Braga', 'Rome']
    wo = linhas[linhas['round'] == 'SF'].iloc[0]
    assert wo.counts_for_elo == 0 and wo.winner_elo_after == wo.winner_elo_before
    laver = linhas[linhas['tourney_name'] == 'Laver Cup'].iloc[0]
    assert laver.counts_for_elo == 0 and laver.training_target == 0
    ret = linhas[linhas['tourney_name'] == 'Braga'].iloc[0]
    assert ret.counts_for_elo == 1 and ret.training_target == 0

    jogadores = pd.read_sql('SELECT name, tml_id, total_wins, total_losses FROM players', conn).set_index('tml_id')
    assert jogadores.loc['A0E2', 'name'] == 'Carlos Alcaraz Garfia'   # o nome mais recente vale para o histórico todo
    assert (linhas['winner_name'] == 'Carlos Alcaraz').sum() == 0
    assert jogadores.loc['S0AG', ['total_wins', 'total_losses']].tolist() == [1, 1]  # W/O e Laver Cup não contam
    conn.close()

    # o loader do treino lê a BD nova sem alterações
    from db import load_matches_for_training
    with sqlite3.connect(db) as c:
        treino = load_matches_for_training(c)
    assert len(treino) == 7 and {'tourney_level', 'score', 'w_svpt'} <= set(treino.columns)


def test_rebuild_replaces_database(tmp_path):
    caminhos, origens = _fontes(tmp_path)
    jogos = tml_data.carregar_jogos(caminhos, origens, 2016)
    jogos = tml_data.aplicar_nomes(jogos, tml_data.nomes_canonicos(jogos))
    db = str(tmp_path / 'tml.db')
    build_tml_db.construir(jogos, db)
    build_tml_db.construir(jogos, db)            # correr outra vez não duplica nada
    with sqlite3.connect(db) as c:
        assert c.execute('SELECT COUNT(*) FROM matches').fetchone()[0] == 7
