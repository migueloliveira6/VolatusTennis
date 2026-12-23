"""generate_predictions.py corre ao nível do módulo e escreve no docs/ ao lado: testa-se numa cópia."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / 'src' / 'generate_predictions.py'


@pytest.mark.parametrize('status', ['no_matches', 'unavailable'])
def test_status_written_by_the_engine_is_kept_and_the_list_is_empty(tmp_path, status):
    predicts = tmp_path / 'docs' / 'predicts'
    for pasta in (tmp_path / 'src', tmp_path / 'previsoes', predicts):
        pasta.mkdir(parents=True)
    shutil.copy(SCRIPT, tmp_path / 'src')
    # um CSV de outro dia, que não se pode publicar como se fosse o de amanhã
    (tmp_path / 'previsoes' / 'previsoes_tenis_2026-12-12.csv').write_text(
        'Torneio,Jogador 1,Jogador 2,Vencedor Previsto,Confiança (%),ELO Diff,H2H,Odd 1,Odd 2,'
        'Superfície,Valor Aposta,ROI Esperado (%)\nRome,A,B,A,60,1,0-0,1.5,2.5,Clay,0,0\n', encoding='utf-8')
    original = {'status': status, 'message': 'mensagem do engine', 'date': '2026-12-24'}
    (predicts / 'status.json').write_text(json.dumps(original), encoding='utf-8')

    r = subprocess.run([sys.executable, '-X', 'utf8', str(tmp_path / 'src' / SCRIPT.name)], capture_output=True, text=True, encoding='utf-8')

    assert r.returncode == 0, r.stderr
    assert json.loads((predicts / 'status.json').read_text(encoding='utf-8')) == original
    assert json.loads((predicts / 'predictions.json').read_text(encoding='utf-8')) == []
