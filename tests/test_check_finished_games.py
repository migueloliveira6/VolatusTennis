"""check_finished_games: deteta ficheiros novos no TML, junta os jogos à BD e decide quando treinar (sem rede)."""
import json
import os
from datetime import date

import check_finished_games as cfg
import tml_data
from test_tml_data import _csv, _linha


class TMLFalso:
    """Faz de TennisMyLife: ficheiros locais com uma data (mtime) que os testes podem mudar."""

    def __init__(self, tmp_path):
        self.tmp = tmp_path
        self.ficheiros = {}   # nome TML -> (caminho, mtime)

    def publicar(self, nome, linhas, mtime):
        self.ficheiros[nome] = (_csv(self.tmp, nome.replace('/', '__'), linhas), mtime)

    def instalar(self, monkeypatch):
        monkeypatch.setattr(tml_data, 'mtimes_remotos',
                            lambda sessao=None: {n: {'name': n, 'mtime': m} for n, (_, m) in self.ficheiros.items()})
        monkeypatch.setattr(tml_data, 'descarregar',
                            lambda nomes, cache_dir=None, offline=False, **kw:
                            {n: self.ficheiros[n][0] for n in nomes if n in self.ficheiros})


def _semana1():
    return [
        _linha('2016-0416', 'Rome', 'M', 20160509, 1, 'S0AG', 'Jannik Sinner', 'F324', 'Roger Federer', surface='Clay'),
        _linha('2016-0416', 'Rome', 'M', 20160509, 2, 'A0E2', 'Carlos Alcaraz', 'Z355', 'Alexander Zverev', surface='Clay'),
    ]


def _treino_falso(chamadas):
    def treinar(db, model_dir, trials=None):
        chamadas.append(db)
        os.makedirs(model_dir, exist_ok=True)
        open(os.path.join(model_dir, cfg.MODELO), 'wb').close()
        with open(os.path.join(model_dir, 'manifest.json'), 'w') as f:
            json.dump([{'metrics': {'accuracy': 0.66, 'logloss': 0.61}}], f)
        return 0
    return treinar


def test_first_run_builds_db_and_trains_then_nothing_to_do(tmp_path, monkeypatch):
    tml = TMLFalso(tmp_path)
    tml.publicar('2016.csv', _semana1(), 't1')
    tml.instalar(monkeypatch)
    chamadas = []
    monkeypatch.setattr(cfg, 'treinar', _treino_falso(chamadas))
    db, modelos = str(tmp_path / 'tml.db'), str(tmp_path / 'modelos')
    kw = dict(db_path=db, model_dir=modelos, ano_inicio=2016, ano_fim=2016, min_novos=3)
    monkeypatch.setattr(cfg, 'TRAIN_START_YEAR', 2016)

    r = cfg.verificar(**kw)
    assert r['novos'] == 2 and r['treinou']           # sem modelo na pasta: treina logo
    assert cfg.ler_estado(modelos)['jogos_treino'] == 2
    assert cfg.ler_estado(modelos)['metricas'] == {'accuracy': 0.66, 'logloss': 0.61}

    r = cfg.verificar(**kw)                            # o TML não mudou
    assert r['alterados'] == [] and r['novos'] == 0 and not r['treinou']
    assert len(chamadas) == 1


def test_new_games_are_merged_and_training_waits_for_min_new(tmp_path, monkeypatch, capsys):
    tml = TMLFalso(tmp_path)
    tml.publicar('2016.csv', _semana1(), 't1')
    tml.instalar(monkeypatch)
    chamadas = []
    monkeypatch.setattr(cfg, 'treinar', _treino_falso(chamadas))
    monkeypatch.setattr(cfg, 'TRAIN_START_YEAR', 2016)
    db, modelos = str(tmp_path / 'tml.db'), str(tmp_path / 'modelos')
    kw = dict(db_path=db, model_dir=modelos, ano_inicio=2016, ano_fim=2016, min_novos=3)
    cfg.verificar(**kw)

    # a semana em curso traz 2 jogos novos (um deles um W/O, que não é jogo de treino)
    tml.publicar('ongoing_tourneys.csv', [
        _linha('2016-0500', 'Halle', '500', 20160613, 1, 'S0AG', 'Jannik Sinner', 'A0E2', 'Carlos Alcaraz', surface='Grass'),
        _linha('2016-0500', 'Halle', '500', 20160613, 2, 'Z355', 'Alexander Zverev', 'F324', 'Roger Federer',
               score='W/O', surface='Grass'),
    ], 'o1')
    r = cfg.verificar(**kw)
    assert r['alterados'] == ['ongoing_tourneys.csv'] and r['novos'] == 2
    assert not r['treinou']                            # só 1 jogo de treino novo, mínimo 3
    assert 'Halle (ATP): 2' in capsys.readouterr().out

    # o torneio passa para o ficheiro do ano (jogos repetidos não contam) e chegam mais jogos
    tml.publicar('2016.csv', _semana1() + [
        _linha('2016-0500', 'Halle', '500', 20160613, 1, 'S0AG', 'Jannik Sinner', 'A0E2', 'Carlos Alcaraz', surface='Grass'),
        _linha('2016-0501', 'Stuttgart', '250', 20160620, 1, 'F324', 'Roger Federer', 'S0AG', 'Jannik Sinner', surface='Grass'),
        _linha('2016-0501', 'Stuttgart', '250', 20160620, 2, 'A0E2', 'Carlos Alcaraz', 'Z355', 'Alexander Zverev', surface='Grass'),
    ], 't2')
    r = cfg.verificar(**kw)
    assert r['novos'] == 2 and r['treinou']            # 1 + 2 jogos de treino desde o último treino
    assert cfg.ler_estado(modelos)['jogos_treino'] == 5
    assert len(chamadas) == 2


def test_dry_run_and_no_training_write_nothing(tmp_path, monkeypatch):
    tml = TMLFalso(tmp_path)
    tml.publicar('2016.csv', _semana1(), 't1')
    tml.instalar(monkeypatch)
    monkeypatch.setattr(cfg, 'treinar', lambda *a, **k: (_ for _ in ()).throw(AssertionError('não devia treinar')))
    db, modelos = str(tmp_path / 'tml.db'), str(tmp_path / 'modelos')

    r = cfg.verificar(db_path=db, model_dir=modelos, ano_inicio=2016, ano_fim=2016, dry_run=True)
    assert r['alterados'] == ['2016.csv'] and not os.path.exists(db)

    r = cfg.verificar(db_path=db, model_dir=modelos, ano_inicio=2016, ano_fim=2016, treino=False)
    assert r['novos'] == 2 and os.path.exists(db) and not os.path.exists(modelos)


def test_failed_training_keeps_previous_state(tmp_path, monkeypatch):
    tml = TMLFalso(tmp_path)
    tml.publicar('2016.csv', _semana1(), 't1')
    tml.instalar(monkeypatch)
    monkeypatch.setattr(cfg, 'treinar', lambda *a, **k: 1)
    modelos = str(tmp_path / 'modelos')
    r = cfg.verificar(db_path=str(tmp_path / 'tml.db'), model_dir=modelos, ano_inicio=2016, ano_fim=2016)
    assert r['erro_treino'] == 1 and cfg.ler_estado(modelos) == {}


def test_github_outputs_and_summary(tmp_path, monkeypatch):
    saida, resumo = tmp_path / 'out.txt', tmp_path / 'summary.md'
    monkeypatch.setenv('GITHUB_OUTPUT', str(saida))
    monkeypatch.setenv('GITHUB_STEP_SUMMARY', str(resumo))
    cfg.escrever_github({'alterados': ['2016.csv'], 'novos': 4, 'bd_atualizada': True, 'treinou': False},
                        str(tmp_path / 'modelos'))
    assert saida.read_text() == 'bd_atualizada=true\ntreinou=false\n'
    assert 'Jogos novos na BD: 4' in resumo.read_text(encoding='utf-8')


def test_treino_inclui_os_jogos_do_ano_corrente(monkeypatch):
    """O treino corre sem --end-year: em janeiro tem de apanhar os jogos do ano novo."""
    import train_model

    class Janeiro(date):
        @classmethod
        def today(cls):
            return cls(2027, 1, 12)

    monkeypatch.setattr(train_model, 'date', Janeiro, raising=False)
    assert train_model.build_parser().parse_args([]).end_year == 2027
