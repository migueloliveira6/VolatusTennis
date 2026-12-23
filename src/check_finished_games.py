#!/usr/bin/env python3
"""Verifica se o TennisMyLife tem jogos terminados novos, junta-os à BD e treina o modelo quando compensa.

1. Pede a lista de ficheiros ao TML (/api/data-files) e compara a data de cada ficheiro com a que
   ficou registada na BD (tabela tml_ficheiros). Sem alterações, termina aqui (um só pedido).
2. Se algo mudou (normalmente o ano corrente e os torneios da semana), descarrega só esses ficheiros
   e reconstrói a BD com build_tml_db.construir: os jogos novos entram na ordem certa e o ELO é
   recalculado de ponta a ponta, por isso jogos que cheguem atrasados também ficam certos.
3. Mostra os jogos novos por torneio.
4. Treina o modelo (src/train_model.py) se desde o último treino entraram pelo menos --min-novos
   jogos de treino, ou se ainda não há modelo nessa pasta. O estado do último treino fica em
   <model-dir>/treino_tml.json.

O modelo vai para models/tml/ (ignorado pelo git), não para models/: o modelo de produção só muda
quando a BD do TML for promovida.

Usage:
    python src/check_finished_games.py --dry-run        # só diz o que mudou no TML
    python src/check_finished_games.py --sem-treino     # atualiza a BD, não treina
    python src/check_finished_games.py                  # atualiza e treina se houver jogos novos suficientes
    python src/check_finished_games.py --min-novos 300 --trials 20
"""
import argparse
import json
import logging
import os
import sqlite3
import subprocess
import sys
from datetime import date, datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tml_data  # noqa: E402
from build_tml_db import CHAVE_SQL, DEFAULT_DB, DEFAULT_START_YEAR, chaves_da_bd, construir, ficheiros_da_bd  # noqa: E402

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger('check_finished_games')

DEFAULT_MODEL_DIR = os.path.join('models', 'tml')
DEFAULT_MIN_NOVOS = 50           # ~ dois ou três dias de ATP + Challengers
TRAIN_START_YEAR = 2014          # o mesmo que train_model.DEFAULT_START_YEAR
ESTADO = 'treino_tml.json'
MODELO = 'tennis_surface_elo_model_xgboost.pkl'


def ficheiros_alterados(necessarios, remotos: dict, usados: dict) -> list:
    """Ficheiros que o TML tem numa versão diferente da usada na BD (ou que a BD ainda não usou)."""
    return sorted(n for n in necessarios if n in remotos and remotos[n].get('mtime') != usados.get(n))


def jogos_de_treino(db_path: str, desde_ano: int = TRAIN_START_YEAR) -> tuple:
    """(nº de jogos que são exemplos de treino, data do último jogo)."""
    with sqlite3.connect(db_path) as conn:
        n = conn.execute('SELECT COUNT(*) FROM matches WHERE training_target = 1 AND tourney_date >= ?',
                         (f'{desde_ano}-01-01',)).fetchone()[0]
        ultimo = conn.execute('SELECT MAX(tourney_date) FROM matches').fetchone()[0]
    return n, ultimo


def ler_estado(model_dir: str) -> dict:
    try:
        with open(os.path.join(model_dir, ESTADO), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return {}


def guardar_estado(model_dir: str, estado: dict):
    os.makedirs(model_dir, exist_ok=True)
    with open(os.path.join(model_dir, ESTADO), 'w', encoding='utf-8') as f:
        json.dump(estado, f, indent=2, ensure_ascii=False)


def resumo_novos(db_path: str, novas_chaves: set, limite: int = 25) -> list:
    """Linhas 'data  torneio (tipo): n jogos' para os jogos que entraram agora."""
    if not novas_chaves:
        return []
    with sqlite3.connect(db_path) as conn:
        linhas = conn.execute(f'SELECT {CHAVE_SQL}, tourney_date, tourney_name, tournament_type FROM matches').fetchall()
    grupos = {}
    for chave, data, torneio, tipo in linhas:
        if chave in novas_chaves:
            k = (torneio, tipo)
            n, d0, d1 = grupos.get(k, (0, data, data))
            grupos[k] = (n + 1, min(d0, data), max(d1, data))
    ordem = sorted(grupos.items(), key=lambda kv: (kv[1][2], kv[0][0]), reverse=True)
    out = [f"  {d0}..{d1}  {torneio} ({tipo}): {n}" for (torneio, tipo), (n, d0, d1) in ordem[:limite]]
    if len(ordem) > limite:
        out.append(f"  … e mais {len(ordem) - limite} torneios")
    return out


def treinar(db_path: str, model_dir: str, trials=None) -> int:
    """Corre o treino normal (train_model.py) sobre esta BD, para esta pasta."""
    cmd = [sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'train_model.py'),
           '--db', db_path, '--model-dir', model_dir]
    if trials is not None:
        cmd += ['--trials', str(trials)]
    logger.info('A treinar: ' + ' '.join(cmd))
    return subprocess.run(cmd).returncode


def metricas_ultimo_treino(model_dir: str) -> dict:
    try:
        with open(os.path.join(model_dir, 'manifest.json'), encoding='utf-8') as f:
            m = json.load(f)[0]['metrics']
        return {k: round(m[k], 4) for k in ('accuracy', 'logloss', 'brier', 'auc') if k in m}
    except (OSError, json.JSONDecodeError, IndexError, KeyError):
        return {}


def verificar(db_path=DEFAULT_DB, model_dir=DEFAULT_MODEL_DIR, ano_inicio=DEFAULT_START_YEAR, ano_fim=None,
              cache_dir=tml_data.CACHE_DIR, min_novos=DEFAULT_MIN_NOVOS, treino=True, forcar_treino=False,
              dry_run=False, trials=None) -> dict:
    """Faz a verificação toda e devolve um resumo (também impresso)."""
    ano_fim = ano_fim or date.today().year
    necessarios = tml_data.ficheiros_necessarios(ano_inicio, ano_fim)
    remotos = tml_data.mtimes_remotos()
    alterados = ficheiros_alterados(necessarios, remotos, ficheiros_da_bd(db_path))
    resultado = {'alterados': alterados, 'novos': 0, 'removidos': 0, 'treinou': False, 'bd_atualizada': False}

    print(f"Ficheiros do TML alterados desde a última atualização da BD: {len(alterados)}")
    for nome in alterados:
        print(f"  {nome} ({remotos[nome].get('mtime')})")

    if dry_run:
        if os.path.exists(db_path):
            n, ultimo = jogos_de_treino(db_path)
            estado = ler_estado(model_dir)
            print(f"BD: último jogo {ultimo} | jogos de treino {n} "
                  f"(último treino: {estado.get('jogos_treino', 'nenhum')})")
        return resultado

    if alterados or not os.path.exists(db_path):
        antes = chaves_da_bd(db_path)
        jogos = tml_data.jogos_tml(ano_inicio, ano_fim, cache_dir=cache_dir)
        usados = {n: remotos[n].get('mtime') for n in necessarios if n in remotos}
        construir(jogos, db_path, usados)
        depois = chaves_da_bd(db_path)
        novas = depois - antes
        resultado.update(novos=len(novas), removidos=len(antes - depois), bd_atualizada=True)
        print(f"\nBD atualizada ({db_path}): +{len(novas)} jogos novos"
              + (f", {len(antes - depois)} corrigidos/retirados pelo TML" if antes - depois else ''))
        print('\n'.join(resumo_novos(db_path, novas)))
    else:
        print('Sem jogos novos no TML: a BD está em dia.')

    n_treino, ultimo = jogos_de_treino(db_path)
    estado = ler_estado(model_dir)
    desde_treino = n_treino - estado.get('jogos_treino', 0)
    tem_modelo = os.path.exists(os.path.join(model_dir, MODELO))
    print(f"\nJogos de treino: {n_treino} (último jogo {ultimo}) | novos desde o último treino: {desde_treino}")

    if not treino:
        print('Treino desligado (--sem-treino).')
        return resultado
    if not (forcar_treino or not tem_modelo or desde_treino >= min_novos):
        print(f"Ainda não compensa treinar (mínimo {min_novos} jogos novos).")
        return resultado

    codigo = treinar(db_path, model_dir, trials)
    if codigo != 0:
        logger.error(f'O treino falhou (código {codigo}); o estado do último treino fica como estava')
        resultado['erro_treino'] = codigo
        return resultado
    guardar_estado(model_dir, {
        'jogos_treino': n_treino,
        'ultimo_jogo': ultimo,
        'treinado_em': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'db': db_path,
        'metricas': metricas_ultimo_treino(model_dir),
    })
    resultado['treinou'] = True
    print(f"✅ Modelo treinado em {model_dir}: {metricas_ultimo_treino(model_dir)}")
    return resultado


def escrever_github(resultado: dict, model_dir: str):
    """No GitHub Actions: saídas do passo (bd_atualizada, treinou) e um resumo na página do run."""
    saida = os.getenv('GITHUB_OUTPUT')
    if saida:
        with open(saida, 'a', encoding='utf-8') as f:
            f.write(f"bd_atualizada={'true' if resultado.get('bd_atualizada') else 'false'}\n")
            f.write(f"treinou={'true' if resultado.get('treinou') else 'false'}\n")
    resumo = os.getenv('GITHUB_STEP_SUMMARY')
    if resumo:
        linhas = ['### Dados TennisMyLife',
                  f"- Ficheiros alterados no TML: {len(resultado.get('alterados', []))}",
                  f"- Jogos novos na BD: {resultado.get('novos', 0)}"]
        if resultado.get('treinou'):
            linhas.append(f"- Modelo treinado de novo: {metricas_ultimo_treino(model_dir)}")
        elif 'erro_treino' in resultado:
            linhas.append(f"- ❌ O treino falhou (código {resultado['erro_treino']})")
        else:
            linhas.append('- Sem treino neste run')
        with open(resumo, 'a', encoding='utf-8') as f:
            f.write('\n'.join(linhas) + '\n')


def build_parser():
    p = argparse.ArgumentParser(description='Junta à BD os jogos novos do TennisMyLife e treina quando compensa')
    p.add_argument('--db', default=DEFAULT_DB)
    p.add_argument('--model-dir', default=DEFAULT_MODEL_DIR, help=f'Pasta do modelo (default: {DEFAULT_MODEL_DIR})')
    p.add_argument('--start-year', type=int, default=DEFAULT_START_YEAR)
    p.add_argument('--cache-dir', default=tml_data.CACHE_DIR)
    p.add_argument('--min-novos', type=int, default=DEFAULT_MIN_NOVOS,
                   help='Jogos de treino novos desde o último treino para voltar a treinar')
    p.add_argument('--trials', type=int, default=None, help='Trials do Optuna no treino')
    p.add_argument('--sem-treino', action='store_true', help='Só atualiza a BD')
    p.add_argument('--forcar-treino', action='store_true', help='Treina mesmo sem jogos novos suficientes')
    p.add_argument('--dry-run', action='store_true', help='Só mostra o que mudou no TML; não escreve nada')
    return p


def main(argv=None) -> int:
    a = build_parser().parse_args(argv)
    r = verificar(a.db, a.model_dir, a.start_year, cache_dir=a.cache_dir, min_novos=a.min_novos,
                  treino=not a.sem_treino, forcar_treino=a.forcar_treino, dry_run=a.dry_run, trials=a.trials)
    escrever_github(r, a.model_dir)
    return 1 if 'erro_treino' in r else 0


if __name__ == '__main__':
    sys.exit(main())
