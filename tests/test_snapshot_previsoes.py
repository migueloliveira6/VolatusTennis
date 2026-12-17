import json
from datetime import datetime, timezone

import snapshot_previsoes as sp

PREVISAO = {'Jogador 1': 'Taylor Fritz', 'Jogador 2': 'Holger Rune', 'Vencedor Previsto': 'Taylor Fritz'}


def _predicts(tmp_path, previsoes, status=None, snapshots=None):
    d = tmp_path / 'predicts'
    (d / 'history').mkdir(parents=True)
    (d / 'predictions.json').write_text(json.dumps(previsoes), encoding='utf-8')
    if status is not None:
        (d / 'status.json').write_text(json.dumps(status), encoding='utf-8')
    for data, conteudo in (snapshots or {}).items():
        (d / 'history' / f'predictions_{data}.json').write_text(json.dumps(conteudo), encoding='utf-8')
    return d


def _ler(d, data):
    return json.loads((d / 'history' / f'predictions_{data}.json').read_text(encoding='utf-8'))


def test_uses_predicted_date_from_status(tmp_path):
    d = _predicts(tmp_path, [PREVISAO], {'status': 'ready', 'date': '2026-12-12'})
    destino, acao = sp.guardar_snapshot(str(d))
    assert acao == 'gravado' and destino.endswith('predictions_2026-12-12.json')
    assert _ler(d, '2026-12-12') == [PREVISAO]


def test_no_matches_does_not_wipe_todays_snapshot(tmp_path):
    """Caso real de 11/12/2026: sem jogos para 12/12, o snapshot de 11/12 (com os jogos
    acrescentados pelo verificador) era substituído por uma lista vazia."""
    d = _predicts(tmp_path, [], {'status': 'no_matches', 'date': '2026-12-12'},
                  snapshots={'2026-12-11': [PREVISAO] * 4})
    agora = datetime(2026, 12, 11, 22, 6, tzinfo=timezone.utc)
    destino, acao = sp.guardar_snapshot(str(d), agora)
    assert destino.endswith('predictions_2026-12-12.json') and acao == 'gravado'
    assert _ler(d, '2026-12-11') == [PREVISAO] * 4
    assert _ler(d, '2026-12-12') == []


def test_empty_list_never_replaces_snapshot_with_predictions(tmp_path):
    d = _predicts(tmp_path, [], {'status': 'no_matches', 'date': '2026-12-12'},
                  snapshots={'2026-12-12': [PREVISAO]})
    _, acao = sp.guardar_snapshot(str(d))
    assert acao == 'mantido' and _ler(d, '2026-12-12') == [PREVISAO]


def test_without_status_falls_back_to_tomorrow_utc(tmp_path):
    d = _predicts(tmp_path, [PREVISAO])
    destino, _ = sp.guardar_snapshot(str(d), datetime(2026, 12, 11, 22, 6, tzinfo=timezone.utc))
    assert destino.endswith('predictions_2026-12-12.json')
