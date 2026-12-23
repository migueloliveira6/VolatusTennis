import json
import sqlite3

import pytest

import generate_elo_site as gerador
from elo_calculator import dynamic_k

COLUNAS = ('tourney_id', 'tourney_name', 'tourney_level', 'surface', 'tourney_date', 'round', 'match_num',
           'winner_name', 'loser_name', 'score')


def criar_bd(caminho, jogos, jogadores):
    conn = sqlite3.connect(caminho)
    conn.execute(f"CREATE TABLE matches ({', '.join(COLUNAS)})")
    conn.execute('CREATE TABLE players (player_id INTEGER, name TEXT, current_elo_hard REAL, '
                 'current_elo_clay REAL, current_elo_grass REAL, last_match_date TEXT)')
    conn.executemany(f"INSERT INTO matches VALUES ({', '.join('?' * len(COLUNAS))})", jogos)
    conn.executemany('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?)', jogadores)
    conn.commit()
    return conn


def jogo(data, vencedor, vencido, superficie='Hard', torneio='T1', nome='Torneio', ronda='R32', num=1, score='6-4 6-4'):
    return (torneio, nome, 'A', superficie, data, ronda, num, vencedor, vencido, score)


JOGADORES = [
    (1, 'Ana', 2000, 1500, 1500, '2026-12-01'),
    (2, 'Bia', 2100, 1900, 1500, '2026-01-10'),
    (3, 'Eva', 2300, 2300, 2300, '2024-06-01'),
]


def test_top10_ordena_por_elo_da_superficie_e_so_inclui_ativos():
    conn = criar_bd(':memory:', [], JOGADORES)
    top = gerador.top10_por_superficie(conn, desde='2025-12-01')
    assert top['hard'] == [{'name': 'Bia', 'elo': 2100, 'player_id': 2}, {'name': 'Ana', 'elo': 2000, 'player_id': 1}]
    assert [j['name'] for j in top['clay']] == ['Bia', 'Ana']
    assert set(top) == {'hard', 'clay', 'grass'}


def test_top10_tem_no_maximo_dez():
    conn = criar_bd(':memory:', [], [(i, f'J{i}', 1500 + i, 1500, 1500, '2026-12-01') for i in range(15)])
    assert [j['name'] for j in gerador.top10_por_superficie(conn, '2026-01-01')['hard']] == [f'J{i}' for i in range(14, 4, -1)]


def test_elo_geral_junta_as_superficies():
    conn = criar_bd(':memory:', [jogo('2026-01-01', 'Ana', 'Bia'), jogo('2026-02-01', 'Ana', 'Bia', 'Clay')], [])
    historico = gerador.elo_geral(gerador.ler_jogos(conn))
    primeiro = 1500 + dynamic_k(0) * 0.5
    assert historico['Ana'][0] == ('2026-01-01', pytest.approx(primeiro))
    # em terra batida continua a partir do ELO que trazia do piso rápido, não de 1500
    esperado = 1 / (1 + 10 ** ((historico['Bia'][0][1] - primeiro) / 400))
    assert historico['Ana'][1] == ('2026-02-01', pytest.approx(primeiro + dynamic_k(1) * (1 - esperado)))


def test_elo_geral_segue_as_regras_dos_jogos_especiais():
    conn = criar_bd(':memory:', [
        jogo('2026-01-01', 'Ana', 'Bia', score='W/O'),
        jogo('2026-01-02', 'Ana', 'Bia', nome='Laver Cup'),
        jogo('2026-01-03', 'Ana', 'Bia', score='6-4 2-1 RET'),
    ], [])
    historico = gerador.elo_geral(gerador.ler_jogos(conn))
    assert historico['Ana'] == [('2026-01-03', pytest.approx(1500 + dynamic_k(0) * 0.5 * 0.5))]


def test_elo_geral_tem_um_valor_por_data_e_respeita_as_rondas():
    conn = criar_bd(':memory:', [
        jogo('2026-01-01', 'Ana', 'Eva', ronda='F', num=1),
        jogo('2026-01-01', 'Ana', 'Bia', ronda='SF', num=2),
    ], [])
    historico = gerador.elo_geral(gerador.ler_jogos(conn))
    assert [data for data, _ in historico['Ana']] == ['2026-01-01']
    assert historico['Bia'][0][1] == pytest.approx(1500 - dynamic_k(0) * 0.5)  # a meia-final conta primeiro


def test_evolucao_escolhe_os_melhores_ativos_e_corta_os_anos_de_arranque():
    historico = {
        'Ana': [('2013-05-01', 1600.0), ('2026-05-01', 2000.123456)],
        'Bia': [('2026-05-01', 2100.0)],
        'Eva': [('2020-01-01', 2500.0)],
    }
    dados = gerador.evolucao(historico, desde='2025-12-01', n=5)
    assert list(dados) == ['Bia', 'Ana']
    assert dados['Ana'] == {'dates': ['2026-05-01'], 'elos': [2000.12]}
    assert list(gerador.evolucao(historico, desde='2025-12-01', n=1)) == ['Bia']


def test_main_escreve_os_dois_ficheiros(tmp_path):
    criar_bd(tmp_path / 'bd.db', [jogo('2026-11-01', 'Ana', 'Bia')], JOGADORES).close()
    assert gerador.main(['--db', str(tmp_path / 'bd.db'), '--output-dir', str(tmp_path / 'data')]) == 0
    top = json.loads((tmp_path / 'data' / 'top10_by_surface.json').read_text(encoding='utf-8'))
    evolucao = json.loads((tmp_path / 'data' / 'elo_trends.json').read_text(encoding='utf-8'))
    # 365 dias contados do último jogo da BD (2026-11-01): a Eva fica de fora
    assert [j['name'] for j in top['hard']] == ['Bia', 'Ana']
    assert list(evolucao) == ['Ana', 'Bia']


def test_main_com_dry_run_nao_escreve(tmp_path):
    criar_bd(tmp_path / 'bd.db', [jogo('2026-11-01', 'Ana', 'Bia')], JOGADORES).close()
    assert gerador.main(['--db', str(tmp_path / 'bd.db'), '--output-dir', str(tmp_path / 'data'), '--dry-run']) == 0
    assert not (tmp_path / 'data').exists()


@pytest.mark.parametrize('preparar', [
    lambda pasta: None,
    lambda pasta: criar_bd(pasta / 'bd.db', [], []).close(),
])
def test_main_sem_bd_ou_sem_jogos_da_erro_e_mantem_os_ficheiros(tmp_path, preparar):
    preparar(tmp_path)
    antigo = tmp_path / 'data' / 'elo_trends.json'
    antigo.parent.mkdir()
    antigo.write_text('{"antigo": true}', encoding='utf-8')
    assert gerador.main(['--db', str(tmp_path / 'bd.db'), '--output-dir', str(tmp_path / 'data')]) == 1
    assert antigo.read_text(encoding='utf-8') == '{"antigo": true}'


def _publicar(pasta, ultima_data, nome='Jannik Sinner'):
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / 'elo_trends.json').write_text(json.dumps({nome: {'dates': ['2024-01-01', ultima_data], 'elos': [1, 2]}}), encoding='utf-8')
    (pasta / 'top10_by_surface.json').write_text(json.dumps({'hard': [{'name': nome}]}), encoding='utf-8')
    return pasta


@pytest.mark.parametrize('publicado, repositorio, fica', [
    ('2026-12-20', '2026-12-14', 'publicado'),
    ('2025-05-01', '2026-12-14', 'repositorio'),
    ('2026-12-14', '2026-12-14', 'repositorio'),
])
def test_repor_fica_com_os_dados_mais_recentes(tmp_path, publicado, repositorio, fica):
    anterior = _publicar(tmp_path / 'gh-pages', publicado, 'publicado')
    destino = _publicar(tmp_path / 'docs', repositorio, 'repositorio')
    assert gerador.main(['--repor', str(anterior), '--output-dir', str(destino)]) == 0
    assert list(json.loads((destino / 'elo_trends.json').read_text(encoding='utf-8'))) == [fica]
    assert json.loads((destino / 'top10_by_surface.json').read_text(encoding='utf-8'))['hard'][0]['name'] == fica


def test_repor_sem_dados_publicados_ou_estragados_nao_mexe(tmp_path):
    destino = _publicar(tmp_path / 'docs', '2026-12-14', 'repositorio')
    antes = (destino / 'elo_trends.json').read_bytes()
    assert gerador.main(['--repor', str(tmp_path / 'nada'), '--output-dir', str(destino)]) == 0
    estragado = _publicar(tmp_path / 'gh-pages', '2026-12-20')
    (estragado / 'elo_trends.json').write_text('<!DOCTYPE html>', encoding='utf-8')
    assert gerador.main(['--repor', str(estragado), '--output-dir', str(destino)]) == 0
    assert (destino / 'elo_trends.json').read_bytes() == antes
