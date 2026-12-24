"""Leitura das páginas do BetExplorer (estrutura real de 24/11/2026, reduzida)."""
import json
from datetime import date, datetime

import pandas as pd
import pytest
import requests

import betexplorer as bx
import engine
from engine import NeuroTennis, inferir_nivel_torneio
from scraper_results import ResultsScraper


def _cabecalho(texto, href='/tennis/atp-singles/x/'):
    return (f'<tr class="js-tournament"><th class="h-text-left" colspan="2">'
            f'<a href="{href}" class="table-main__tournament table-main__tournament--tennis">'
            f'<i><img alt="Italy"></i><i class="tennis_tournament_type tennis_tournament_type--ms"></i>{texto}</a>'
            f'</th><th class="table-main__odds"></th><th class="table-main__odds"></th></tr>')


def _por_comecar(dt, casa, fora, href, odds=('1.67', '2.16'), agora='24,11,2026,12,00'):
    celulas = ''.join(f'<td class="table-main__odds"><button data-odd="{o}"></button></td>' for o in odds)
    return (f'<tr data-dt="{dt}" data-dt-now="{agora}"><td class="table-main__tt">'
            f'<span class="table-main__time">18:40</span>'
            f'<a class="table-main__teamsLink" href="{href}">'
            f'<span class="table-main__teamLine table-main__teamLine--home">{casa}</span>'
            f'<span class="table-main__teamLine table-main__teamLine--away">{fora}</span></a></td>'
            f'<td class="table-main__streams" data-live-cell="score"><a href="{href}"></a></td>{celulas}</tr>')


def _terminado(dt, casa, fora, href, resultado, parciais, vencedor='casa'):
    casa = f'<strong>{casa}</strong>' if vencedor == 'casa' else casa
    fora = f'<strong>{fora}</strong>' if vencedor == 'fora' else fora
    return (f'<tr data-dt="{dt}" data-dt-now="24,11,2026,20,00"><td class="table-main__tt">'
            f'<span class="table-main__time table-main__time--fin">FIN</span>'
            f'<a class="table-main__teamsLink" href="{href}">'
            f'<span class="table-main__teamLine table-main__teamLine--home">{casa}</span>'
            f'<span class="table-main__teamLine table-main__teamLine--away">{fora}</span></a></td>'
            f'<td class="table-main__result"><a href="{href}"><strong>{resultado}</strong></a></td>'
            f'<td class="table-main__partial" colspan="2">{parciais}</td></tr>')


def _pagina(*tbodies):
    corpo = ''.join(f'<tbody data-key="{i}">{t}</tbody>' for i, t in enumerate(tbodies))
    return f'<html><body><table class="table-main only12">{corpo}</table></body></html>'


PAGINA_DIA = _pagina(
    _cabecalho('ATP - Singles: Rome, clay')
    + _por_comecar('25,11,2026,14,00', 'Sinner J.', 'Alcaraz C.', '/tennis/atp-singles/rome/sinner-alcaraz/A1/')
    + _por_comecar('24,11,2026,11,00', 'Ruud C.', 'Fritz T.', '/tennis/atp-singles/rome/ruud-fritz/A2/')  # já passou
    + _por_comecar('26,11,2026,10,00', 'Rune H.', 'Paul T.', '/tennis/atp-singles/rome/rune-paul/A3/'),  # outro dia
    _cabecalho('ATP - Singles: Davis Cup - World Group')
    + _por_comecar('25,11,2026,16,20', 'Machac T.', 'Draxl L.', '/tennis/atp-singles/davis/machac-draxl/D1/', odds=()),
    _cabecalho('Challenger Men - Singles: Yokohama, hard', '/tennis/challenger-men-singles/yokohama/')
    + _por_comecar('25,11,2026,03,00', 'Zhu E.', 'Cook E.', '/tennis/challenger-men-singles/yokohama/zhu-cook/C1/'),
    _cabecalho('ATP - Doubles: Davis Cup - World Group', '/tennis/atp-doubles/davis/')
    + _por_comecar('25,11,2026,19,00', 'Machac/Pavlasek', 'Diallo/Galarneau', '/tennis/atp-doubles/davis/d/D2/'),
)

PAGINA_RESULTADOS = _pagina(
    _cabecalho('ATP - Singles: Finals - Turin, hard')
    + _terminado('15,11,2026,14,00', 'Zverev A.', 'Jodar R.', '/tennis/atp-singles/finals/z-j/F1/', '2:0', '(6:4, 6:4)')
    + _terminado('15,11,2026,20,30', 'Fils A.', 'Shelton B.', '/tennis/atp-singles/finals/f-s/F2/', '1:2',
                 '(2:6, 7:6<sup>5</sup>, 3:6)', vencedor='fora')
    + _terminado('15,11,2026,22,00', 'Fritz T.', 'Rune H.', '/tennis/atp-singles/finals/f-r/F3/',
                 'WO.', '', vencedor='casa')
    + _terminado('15,11,2026,23,00', 'Ruud C.', 'De Minaur A.', '/tennis/atp-singles/finals/r-d/F4/',
                 '0:1 <span title="Retired">RET.</span>', '(6<sup>3</sup>:7, 1:0)', vencedor='fora')
    + _terminado('14,11,2026,20,00', 'Sinner J.', 'Musetti L.', '/tennis/atp-singles/finals/s-m/F5/', '2:0', '(6:1, 6:1)'),
)

NOMES = {
    '/tennis/atp-singles/rome/sinner-alcaraz/A1/': ('Sinner Jannik', 'Alcaraz Carlos'),
    '/tennis/atp-singles/rome/ruud-fritz/A2/': ('Ruud Casper', 'Fritz Taylor'),
    '/tennis/atp-singles/davis/machac-draxl/D1/': ('Machac Tomas', 'Draxl Liam'),
    '/tennis/atp-singles/finals/z-j/F1/': ('Zverev Alexander', 'Jodar Rafael'),
    '/tennis/atp-singles/finals/f-s/F2/': ('Fils Arthur', 'Shelton Ben'),
    '/tennis/atp-singles/finals/f-r/F3/': ('Fritz Taylor', 'Rune Holger'),
    '/tennis/atp-singles/finals/r-d/F4/': ('Ruud Casper', 'De Minaur Alex'),
}


def _pagina_jogo(casa, fora):
    # cada jogador aparece duas vezes (foto sem texto e nome), como na página real
    links = ''.join(f'<a href="/tennis/player/{n.lower().replace(" ", "-")}/x/"></a>'
                    f'<h2><a href="/tennis/player/{n.lower().replace(" ", "-")}/x/">{n}</a></h2>'
                    for n in (casa, fora))
    return f'<html><body><h1>{casa} vs {fora} H2H Stats &amp; Odds</h1>{links}</body></html>'


class FakeCliente(bx.BetExplorerClient):
    """Cliente sem rede: devolve as páginas acima."""
    def __init__(self, lista):
        super().__init__(lookup_path='nao_existe.csv')
        self.lista = lista
        self.pedidos = []

    def html(self, url):
        self.pedidos.append(url)
        caminho = url.replace(bx.BASE_URL, '')
        if caminho in NOMES:
            return _pagina_jogo(*NOMES[caminho])
        return self.lista


def test_header_gives_tournament_and_surface():
    assert bx.separar_cabecalho('ATP - Singles: Rome, clay') == ('Rome', 'Clay')
    assert bx.separar_cabecalho('ATP - Singles: Finals - Turin, hard') == ('Finals - Turin', 'Hard')
    assert bx.separar_cabecalho('ATP - Singles: Davis Cup - World Group') == ('Davis Cup - World Group', None)


def test_list_keeps_only_atp_singles_of_the_requested_day():
    jogos = bx.ler_lista(PAGINA_DIA, date(2026, 11, 25))
    assert [(j.torneio, j.casa) for j in jogos] == [('Rome', 'Sinner J.'), ('Davis Cup - World Group', 'Machac T.')]
    sinner, machac = jogos
    assert (sinner.odd_casa, sinner.odd_fora, sinner.superficie) == (1.67, 2.16, 'Clay')
    assert not sinner.iniciado and not sinner.terminado
    assert (machac.odd_casa, machac.odd_fora) == (None, None)


def test_match_is_started_when_its_time_has_passed():
    # ao vivo não aparece no HTML do servidor: conta a hora marcada face a data-dt-now
    jogos = bx.ler_lista(PAGINA_DIA, date(2026, 11, 24))
    assert [(j.casa, j.iniciado) for j in jogos] == [('Ruud C.', True)]


def test_names_from_match_page_are_converted_like_before():
    assert bx.ler_nomes_jogo(_pagina_jogo('Auger-Aliassime Felix', 'Lehecka Jiri')) == \
        ('Auger-Aliassime Felix', 'Lehecka Jiri')
    assert bx.converter_nome('Auger-Aliassime Felix', 'nao_existe.csv') == 'Felix Auger Aliassime'
    assert bx.converter_nome('De Minaur Alex', 'nao_existe.csv') == 'Alex De Minaur'


def test_engine_groups_matches_with_full_names_and_surface():
    cliente = FakeCliente(PAGINA_DIA)
    jogos = NeuroTennis(cliente=cliente).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))
    assert list(jogos) == ['Rome', 'Davis Cup - World Group']
    sinner = jogos['Rome'][0]
    assert (sinner.player1, sinner.player2, sinner.odd1, sinner.odd2, sinner.superficie) == \
        ('Jannik Sinner', 'Carlos Alcaraz', 1.67, 2.16, 'Clay')
    assert cliente.pedidos[0] == 'https://www.betexplorer.com/tennis/next/?year=2026&month=11&day=25'


def test_tournament_levels_for_betexplorer_names():
    assert inferir_nivel_torneio('Finals - Turin') == 'F'
    assert inferir_nivel_torneio('Davis Cup - World Group') == 'D'
    assert inferir_nivel_torneio('Australian Open') == 'G'
    assert inferir_nivel_torneio('Rome') == 'M'
    assert inferir_nivel_torneio('Stockholm') == 'A'


def test_results_winner_score_and_walkovers():
    cliente = FakeCliente(PAGINA_RESULTADOS)
    df = ResultsScraper(cliente=cliente).scrape_results(pd.Timestamp('2026-11-15').to_pydatetime())
    assert df[['winner', 'loser', 'score']].values.tolist() == [
        ['Alexander Zverev', 'Rafael Jodar', '6-4 6-4'],
        ['Ben Shelton', 'Arthur Fils', '6-2 6-7(5) 6-3'],   # do ponto de vista do vencedor
        ['Alex De Minaur', 'Casper Ruud', '7-6(3) 0-1 RET'],  # desistência conta; W.O. não
    ]
    assert set(df['tourney_name']) == {'Finals - Turin'} and set(df['surface']) == {'Hard'}
    assert set(df['date']) == {'2026-11-15'}


def test_tiebreak_in_the_last_set_keeps_its_closing_bracket():
    celula = bx.BeautifulSoup('<td>(6:3, 7:6<sup>4</sup>)</td>', 'lxml').td
    assert bx._parciais(celula) == [('6', '3'), ('7', '6(4)')]


@pytest.mark.parametrize('endereco, casa, fora, esperado', [
    # endereços e nomes reais, confirmados nas páginas dos jogos
    ('shelton-ben-rinderknech-arthur', 'Shelton B.', 'Rinderknech A.', ('Shelton Ben', 'Rinderknech Arthur')),
    ('svrcina-dalibor-mpetshi-perricard-giovanni', 'Svrcina D.', 'Mpetshi Perricard G.',
     ('Svrcina Dalibor', 'Mpetshi Perricard Giovanni')),
    ('hijikata-rinky-etcheverry-tomas-martin', 'Hijikata R.', 'Etcheverry T. M.',
     ('Hijikata Rinky', 'Etcheverry Tomas Martin')),
    ('struff-jan-lennard-ruud-casper', 'Struff J-L.', 'Ruud C.', ('Struff Jan-Lennard', 'Ruud Casper')),
    ('landaluce-martin-blanch-darwin', 'Landaluce M.', 'Blanch Dar.', ('Landaluce Martin', 'Blanch Darwin')),
    ('arthur-fils-fritz-taylor', 'Fils A.', 'Fritz T.', ('Fils Arthur', 'Fritz Taylor')),              # ordem trocada
    ('cina-federico-schwarzler-joel-josef', 'Cina F.', 'Schwaerzler J. J.',
     ('Cina Federico', 'Schwaerzler Joel Josef')),                                                       # ä de duas formas
    ('moeller-elmer-pieczonka-filip', 'Moller E.', 'Pieczonka F.', ('Moller Elmer', 'Pieczonka Filip')),
    # o endereço não chega: tem nomes a mais, um ano, ou não bate certo com a lista
    ('berrettini-matteo-alcaraz-garfia-carlos', 'Berrettini M.', 'Alcaraz C.', None),
    ('watanuki-yosuke-1998-imamura-masamichi', 'Watanuki Y.', 'Imamura M.', None),
    ('hernandez-juan-alejandro-gengel-marek', 'Hernandez A.', 'Gengel M.', None),
    ('sun-fajing-wu-tung-lin', 'Sun F.', 'Wu Tung-Lin', None),
    ('outro-jogo-qualquer', 'Sinner J.', 'Alcaraz C.', None),
])
def test_full_names_from_the_match_address(endereco, casa, fora, esperado):
    assert bx.nomes_do_endereco(f'/tennis/atp-singles/rome/{endereco}/AbC123/', casa, fora) == esperado


def test_malformed_address_gives_no_names():
    for href in ('', '/', '/x/', 'https://exemplo.pt'):
        assert bx.nomes_do_endereco(href, 'Sinner J.', 'Alcaraz C.') is None


def _jogo(endereco, casa, fora):
    return bx.JogoLista('Rome', 'Clay', f'/tennis/atp-singles/rome/{endereco}/x/', casa, fora, datetime(2026, 11, 25))


def test_match_page_is_only_requested_when_the_address_is_not_enough(relogio):
    cliente = _cliente(_pagina_jogo('Berrettini Matteo', 'Alcaraz Carlos'))
    assert cliente.nomes_completos(_jogo('shelton-ben-ruud-casper', 'Shelton B.', 'Ruud C.')) == ('Ben Shelton', 'Casper Ruud')
    assert cliente.session.pedidos == []
    alcaraz = _jogo('berrettini-matteo-alcaraz-garfia-carlos', 'Berrettini M.', 'Alcaraz C.')
    assert cliente.nomes_completos(alcaraz) == ('Matteo Berrettini', 'Carlos Alcaraz')
    assert len(cliente.session.pedidos) == 1


# --- Ritmo dos pedidos e recusas -------------------------------------------------------------

class Relogio:
    """Substitui o time do módulo: as esperas ficam registadas e não demoram."""
    def __init__(self):
        self.agora, self.esperas = 1000.0, []

    def monotonic(self):
        return self.agora

    def sleep(self, segundos):
        self.esperas.append(segundos)
        self.agora += segundos


class SessaoFalsa:
    """Responde a cada pedido com o próximo item: código, (código, cabeçalhos), HTML ou exceção."""
    def __init__(self, *respostas):
        self.respostas, self.pedidos = list(respostas), []

    def get(self, url, timeout=None):
        self.pedidos.append(url)
        item = self.respostas.pop(0)
        if isinstance(item, Exception):
            raise item
        codigo, cabecalhos = item if isinstance(item, tuple) else (item, {})
        r = requests.Response()
        r.url, r.headers = url, requests.structures.CaseInsensitiveDict(cabecalhos)
        r.status_code = codigo if isinstance(codigo, int) else 200
        r._content = b'' if isinstance(codigo, int) else codigo.encode('utf-8')
        return r

    def close(self):
        pass


@pytest.fixture
def relogio(monkeypatch):
    r = Relogio()
    monkeypatch.setattr(bx, 'time', r, raising=False)
    return r


def _cliente(*respostas):
    cliente = bx.BetExplorerClient(lookup_path='nao_existe.csv')
    cliente.session = SessaoFalsa(*respostas)
    return cliente


def test_requests_are_spaced(relogio):
    cliente = _cliente('a', 'b', 'c')
    assert cliente.html('u1') == 'a'
    assert relogio.esperas == []                       # o primeiro pedido não espera
    cliente.html('u2')
    assert relogio.esperas == [bx.PAUSA]
    relogio.agora += 60                                # já passou tempo suficiente
    cliente.html('u3')
    assert relogio.esperas == [bx.PAUSA]


def test_refused_request_is_retried_after_waiting(relogio):
    cliente = _cliente(429, 503, PAGINA_DIA)
    assert len(cliente.jogos_do_dia(date(2026, 11, 25))) == 2
    assert relogio.esperas == list(bx.ESPERAS[:2])


def test_network_failure_is_retried(relogio):
    assert _cliente(requests.ConnectionError('sem rede'), 'ok').html('u') == 'ok'


@pytest.mark.parametrize('pedido, esperado', [
    ('45', 45), ('5', None),   # None: a nossa espera, que é maior
    ('Wed, 21 Oct 2026 07:28:00 GMT', None),
])
def test_retry_after_header_is_respected(relogio, pedido, esperado):
    _cliente((429, {'Retry-After': pedido}), 'ok').html('u')
    assert relogio.esperas == [esperado or bx.ESPERAS[0]]


def test_too_long_retry_after_gives_up_without_waiting(relogio):
    cliente = _cliente((429, {'Retry-After': '86400'}))
    with pytest.raises(bx.BetExplorerIndisponivel):
        cliente.html('u')
    assert relogio.esperas == []


def test_gives_up_after_the_last_retry_and_stops_asking(relogio):
    cliente = _cliente(*[429] * (len(bx.ESPERAS) + 1))
    with pytest.raises(bx.BetExplorerIndisponivel, match='429'):
        cliente.html('u')
    pedidos, esperas = len(cliente.session.pedidos), list(relogio.esperas)
    assert esperas == list(bx.ESPERAS)
    with pytest.raises(bx.BetExplorerIndisponivel):    # não insiste nos jogos seguintes
        cliente.html('outro')
    assert (len(cliente.session.pedidos), relogio.esperas) == (pedidos, esperas)


def test_page_without_the_match_table_is_not_an_empty_day(relogio):
    with pytest.raises(bx.BetExplorerIndisponivel):
        _cliente('<html><body>Verify you are human</body></html>').jogos_do_dia(date(2026, 11, 25))


def test_engine_does_not_report_a_refused_list_as_no_matches(relogio):
    for recusa in ([429] * (len(bx.ESPERAS) + 1), [403]):
        with pytest.raises(bx.BetExplorerIndisponivel):
            NeuroTennis(cliente=_cliente(*recusa)).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))


def test_unexpected_error_reading_the_list_is_not_an_empty_day(relogio, monkeypatch):
    monkeypatch.setattr(bx, 'ler_lista', lambda html, dia: 1 / 0)
    with pytest.raises(bx.BetExplorerIndisponivel, match='division'):
        _cliente(PAGINA_DIA).jogos_do_dia(date(2026, 11, 25))


def test_day_without_atp_matches_is_still_empty(relogio):
    jogos = NeuroTennis(cliente=_cliente(PAGINA_DIA)).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 12, 25))
    assert jogos == {}


def test_matches_read_before_a_refusal_are_kept(relogio):
    recusa = [429] * (len(bx.ESPERAS) + 1)
    cliente = _cliente(PAGINA_DIA, _pagina_jogo('Sinner Jannik', 'Alcaraz Carlos'), *recusa)
    jogos = NeuroTennis(cliente=cliente).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))
    assert [(j.player1, j.player2) for js in jogos.values() for j in js] == [('Jannik Sinner', 'Carlos Alcaraz')]


def test_refused_match_page_only_loses_the_matches_that_need_one(relogio):
    pagina = _pagina(_cabecalho('ATP - Singles: Rome, clay') + ''.join(
        _por_comecar('25,11,2026,14,00', casa, fora, f'/tennis/atp-singles/rome/{endereco}/{endereco}/')
        for casa, fora, endereco in (('Berrettini M.', 'Alcaraz C.', 'berrettini-matteo-alcaraz-garfia-carlos'),
                                     ('Shelton B.', 'Ruud C.', 'shelton-ben-ruud-casper'))))
    cliente = _cliente(pagina, *[429] * (len(bx.ESPERAS) + 1))
    jogos = NeuroTennis(cliente=cliente).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))
    assert [(j.player1, j.player2) for j in jogos['Rome']] == [('Ben Shelton', 'Casper Ruud')]


def test_refusal_before_any_name_is_read_is_unavailable(relogio):
    cliente = _cliente(PAGINA_DIA, *[429] * (len(bx.ESPERAS) + 1))
    with pytest.raises(bx.BetExplorerIndisponivel):
        NeuroTennis(cliente=cliente).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))


def test_missing_match_page_only_loses_that_name(relogio):
    cliente = _cliente(PAGINA_DIA, 404, _pagina_jogo('Machac Tomas', 'Fils Arthur'))
    jogos = NeuroTennis(cliente=cliente).extrair_jogos_agrupados_por_torneio(data_alvo=date(2026, 11, 25))
    assert [j.player1 for js in jogos.values() for j in js] == ['Unknown', 'Tomas Machac']


def test_refused_results_are_empty_and_logged_as_a_refusal(relogio, caplog):
    df = ResultsScraper(cliente=_cliente(*[429] * (len(bx.ESPERAS) + 1))).scrape_results(
        pd.Timestamp('2026-11-15').to_pydatetime())
    assert df.empty and '429' in caplog.text


# --- O que o engine diz quando não há jogos e quando não os conseguiu ler ----------------------

class ScraperFalso:
    def __init__(self, resultado):
        self.resultado = resultado

    def extrair_jogos_agrupados_por_torneio(self, dias_offset=1, data_alvo=None):
        if isinstance(self.resultado, Exception):
            raise self.resultado
        return self.resultado


@pytest.fixture
def saida(monkeypatch, tmp_path):
    """Sem Telegram real: as mensagens ficam numa lista e o estado do site vai para tmp_path."""
    enviados, status = [], tmp_path / 'status.json'
    monkeypatch.setattr(engine, 'enviar_telegram', lambda msg, *a: enviados.append(msg) or True)
    monkeypatch.setattr(engine, 'SITE_STATUS_PATH', str(status))
    return enviados, lambda: json.loads(status.read_text(encoding='utf-8'))


def test_no_matches_message_only_when_the_list_was_read(saida):
    enviados, status = saida
    assert engine.procurar_jogos(ScraperFalso({}), datetime(2026, 12, 24)) == {}
    assert enviados == ['Não há jogos de ténis disponíveis para 24/12/2026.']
    assert status() == {'status': 'no_matches', 'message': enviados[0], 'date': '2026-12-24'}


def test_refused_list_says_it_could_not_be_read(saida):
    enviados, status = saida
    recusa = bx.BetExplorerIndisponivel('429')
    assert engine.procurar_jogos(ScraperFalso(recusa), datetime(2026, 12, 24)) == {}
    assert enviados == ['Não foi possível obter os jogos de 24/12/2026. '
                        'As previsões ficam disponíveis assim que a informação voltar.']
    assert status() == {'status': 'unavailable', 'message': enviados[0], 'date': '2026-12-24'}


def test_matches_found_send_nothing_yet(saida):
    enviados, _ = saida
    jogos = {'Rome': ['jogo']}
    assert engine.procurar_jogos(ScraperFalso(jogos), datetime(2026, 12, 24)) == jogos
    assert enviados == []
