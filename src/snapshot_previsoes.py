#!/usr/bin/env python3
"""Guarda o snapshot do dia previsto: predicts/history/predictions_<data>.json.

O comparador do dia seguinte avalia este ficheiro, e o check_new_matches.py acrescenta-lhe jogos.

A data é a do status.json, que o engine.py escreve sempre com o dia previsto, haja jogos
ou não. Antes vinha do nome do CSV de previsões. Quando não havia jogos não há CSV, e a data
passava a ser hoje (UTC): o predictions.json vazio ia por cima do snapshot de hoje e apagava
as previsões que o comparador ainda ia avaliar.

Um predictions.json vazio também nunca substitui um snapshot que já tem previsões.

Usage:
    python src/snapshot_previsoes.py [--site-dir docs]
"""
import argparse
import json
import os
import sys
from datetime import datetime, timedelta, timezone


def _ler_json(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return default


def data_prevista(predicts_dir: str, agora: datetime | None = None) -> str:
    """Data do status.json (YYYY-MM-DD); se faltar, amanhã em UTC, que é o dia que o engine prevê."""
    status = _ler_json(os.path.join(predicts_dir, 'status.json'), {})
    data = str(status.get('date', ''))[:10]
    try:
        datetime.strptime(data, '%Y-%m-%d')
        return data
    except ValueError:
        agora = agora or datetime.now(timezone.utc)
        return (agora + timedelta(days=1)).strftime('%Y-%m-%d')


def guardar_snapshot(predicts_dir: str, agora: datetime | None = None) -> tuple[str, str]:
    """Devolve (caminho do snapshot, 'gravado' | 'mantido')."""
    data = data_prevista(predicts_dir, agora)
    destino = os.path.join(predicts_dir, 'history', f'predictions_{data}.json')
    previsoes = _ler_json(os.path.join(predicts_dir, 'predictions.json'), [])
    existente = _ler_json(destino, [])

    if not previsoes and existente:
        return destino, 'mantido'

    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino, 'w', encoding='utf-8') as f:
        json.dump(previsoes, f, ensure_ascii=False, indent=4)
    return destino, 'gravado'


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Guarda o snapshot das previsões do dia previsto')
    parser.add_argument('--site-dir', default='docs', help='Pasta com predicts/ (default: docs)')
    args = parser.parse_args(argv)

    destino, acao = guardar_snapshot(os.path.join(args.site_dir, 'predicts'))
    if acao == 'mantido':
        print(f"ℹ️  Sem previsões novas: mantido o snapshot existente {destino}")
    else:
        print(f"✅ Snapshot salvo: {destino} (usado no compare de amanhã)")
    return 0


if __name__ == '__main__':
    sys.exit(main())
