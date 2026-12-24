"""Leitura das páginas de ténis do BetExplorer (substitui o TennisExplorer, que fecha a 16/12/2026).

Páginas usadas:
- Jogos de um dia: /tennis/next/?year=&month=&day=  (por começar, com odds)
- Resultados de um dia: /tennis/results/?year=&month=&day=
- Página de um jogo, para o nome completo dos jogadores (a lista mostra "Sinner J."), só quando
  o endereço do jogo não chega ("sinner-jannik-alcaraz-carlos"): ver nomes_do_endereco

Estrutura da lista (table.table-main):
- um <tbody> por torneio e dia, com o cabeçalho tr.js-tournament
  ("ATP - Singles: Rome, clay", "Challenger Men - Singles: ...", "ATP - Doubles: ...");
- uma linha tr[data-dt] por jogo, com data-dt="d,m,aaaa,h,min" (hora do servidor, CET) e
  data-dt-now com a hora do servidor no momento do pedido;
- jogador da casa e visitante em .table-main__teamLine--home/--away; o vencedor vem em <strong>;
- odds em td.table-main__odds button[data-odd]; resultado em td.table-main__result
  ("2:1", "0:2 RET.", "WO.", "CAN."), parciais em td.table-main__partial ("(6:4, 7:6<sup>5</sup>)").

A página de um dia mostra também jogos dos dias vizinhos, por isso filtra-se pela data de data-dt.
O resultado ao vivo é preenchido por JavaScript: no HTML do servidor um jogo ao vivo parece por
começar, por isso "iniciado" também conta jogos cuja hora marcada já passou.

O BetExplorer recusa (429) os pedidos do GitHub ao fim de muito poucos seguidos, às vezes logo ao
primeiro. Por isso fazem-se o mínimo de pedidos, espaçados (PAUSA), e uma recusa ou falha
repete-se depois de esperar (ESPERAS). Se mesmo assim não der, o erro é BetExplorerIndisponivel: quem chama tem de o
distinguir de um dia sem jogos.
"""

import logging
import re
import time
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Dict, List, Optional, Tuple

import requests
from bs4 import BeautifulSoup

try:
    from name_lookup import apply_name_lookup
except ImportError:
    from src.name_lookup import apply_name_lookup

logger = logging.getLogger(__name__)

BASE_URL = "https://www.betexplorer.com"
PREFIXO_ATP_SINGLES = "ATP - Singles:"
SUPERFICIES = {"hard": "Hard", "clay": "Clay", "grass": "Grass", "carpet": "Carpet"}

HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en;q=0.9,pt-PT;q=0.8",
}

PAUSA = 1.5                      # segundos entre pedidos seguidos
ESPERAS = (30, 60, 120, 240)     # segundos antes de cada nova tentativa
ESPERA_MAXIMA = 300              # se o Retry-After pedir mais do que isto, desiste-se logo
CODIGOS_A_REPETIR = {429, 500, 502, 503, 504}


class BetExplorerIndisponivel(requests.RequestException):
    """O BetExplorer recusou os pedidos ou não deu para ler a página: não quer dizer que não haja jogos."""


@dataclass
class JogoLista:
    """Um jogo tal como aparece na lista do dia (nomes ainda abreviados)."""
    torneio: str                     # "Rome", "Finals - Turin", "Davis Cup - World Group"
    superficie: Optional[str]        # "Hard"/"Clay"/"Grass" do cabeçalho, ou None
    href: str                        # página do jogo (dá os nomes completos)
    casa: str                        # "Sinner J."
    fora: str
    inicio: datetime                 # hora marcada (servidor)
    odd_casa: Optional[float] = None
    odd_fora: Optional[float] = None
    terminado: bool = False          # tem resultado (FIN)
    iniciado: bool = False           # terminado ou hora marcada já passou
    estado: str = ""                 # "", "RET", "WO", "CAN"
    vencedor: Optional[str] = None   # "casa" / "fora" / None
    parciais: List[Tuple[str, str]] = field(default_factory=list)  # [("6", "4"), ("7", "6(5)")]


def url_dia(pagina: str, dia: date) -> str:
    """pagina = 'next' (jogos do dia) ou 'results'."""
    return f"{BASE_URL}/tennis/{pagina}/?year={dia.year}&month={dia.month:02d}&day={dia.day:02d}"


def _data_hora(valor: Optional[str]) -> Optional[datetime]:
    try:
        d, m, a, h, mi = (int(x) for x in (valor or "").split(","))
        return datetime(a, m, d, h, mi)
    except (ValueError, TypeError):
        return None


def separar_cabecalho(cabecalho: str) -> Tuple[str, Optional[str]]:
    """'ATP - Singles: Rome, clay' -> ('Rome', 'Clay'); sem piso -> (nome, None)."""
    nome = cabecalho.split(":", 1)[1].strip() if ":" in cabecalho else cabecalho.strip()
    superficie = None
    if "," in nome:
        base, sufixo = nome.rsplit(",", 1)
        chave = sufixo.strip().lower().split()[0] if sufixo.strip() else ""
        if chave in SUPERFICIES:
            nome, superficie = base.strip(), SUPERFICIES[chave]
    return nome, superficie


def _odd(td) -> Optional[float]:
    botao = td.find("button") if td else None
    try:
        return float(botao["data-odd"]) if botao and botao.get("data-odd") else None
    except ValueError:
        return None


def _parciais(td) -> List[Tuple[str, str]]:
    """'(6:4, 6<sup>5</sup>:7)' -> [('6','4'), ('6(5)','7')]."""
    if not td:
        return []
    for sup in td.find_all("sup"):
        sup.replace_with(f"({sup.get_text(strip=True)})")
    # só os parênteses de fora: o último set pode acabar em tie-break, "7:6(4)"
    texto = td.get_text("", strip=True).removeprefix("(").removesuffix(")")
    sets = []
    for parte in texto.split(","):
        if ":" in parte:
            a, b = parte.strip().split(":", 1)
            sets.append((a.strip(), b.strip()))
    return sets


def _linha_para_jogo(tr, torneio: str, superficie: Optional[str]) -> Optional[JogoLista]:
    link = tr.select_one("a.table-main__teamsLink")
    casa = tr.select_one(".table-main__teamLine--home")
    fora = tr.select_one(".table-main__teamLine--away")
    inicio = _data_hora(tr.get("data-dt"))
    if not (link and casa and fora and inicio):
        return None

    agora = _data_hora(tr.get("data-dt-now"))
    hora = tr.select_one(".table-main__time")
    terminado = bool(hora and "table-main__time--fin" in (hora.get("class") or []))
    resultado = tr.select_one("td.table-main__result")
    texto_resultado = resultado.get_text(" ", strip=True).upper() if resultado else ""
    estado = next((e for e in ("RET", "WO", "CAN") if e in texto_resultado.replace(".", "")), "")

    vencedor = None
    if casa.find("strong"):
        vencedor = "casa"
    elif fora.find("strong"):
        vencedor = "fora"

    odds = tr.select("td.table-main__odds")
    return JogoLista(
        torneio=torneio,
        superficie=superficie,
        href=link.get("href", ""),
        casa=casa.get_text(" ", strip=True),
        fora=fora.get_text(" ", strip=True),
        inicio=inicio,
        odd_casa=_odd(odds[0]) if len(odds) >= 2 else None,
        odd_fora=_odd(odds[1]) if len(odds) >= 2 else None,
        terminado=terminado,
        iniciado=terminado or bool(texto_resultado) or (agora is not None and inicio <= agora),
        estado=estado,
        vencedor=vencedor,
        parciais=_parciais(tr.select_one("td.table-main__partial")),
    )


def ler_lista(html: str, dia: date, prefixo: str = PREFIXO_ATP_SINGLES) -> List[JogoLista]:
    """Jogos da data `dia` em torneios cujo cabeçalho começa por `prefixo` (ATP singulares)."""
    soup = BeautifulSoup(html, "lxml")
    jogos, vistos = [], set()
    for tbody in soup.select("table.table-main tbody"):
        cab = tbody.select_one("a.table-main__tournament")
        cabecalho = cab.get_text(" ", strip=True) if cab else ""
        if not cabecalho.startswith(prefixo):
            continue
        torneio, superficie = separar_cabecalho(cabecalho)
        for tr in tbody.select("tr[data-dt]"):
            jogo = _linha_para_jogo(tr, torneio, superficie)
            if jogo and jogo.inicio.date() == dia and jogo.href not in vistos:
                vistos.add(jogo.href)
                jogos.append(jogo)
    return jogos


def _letras(texto: str) -> str:
    """Só letras, sem acentos nem maiúsculas; "ae"/"oe"/"ue" valem o mesmo que "a"/"o"/"u" (ä, ö, ü)."""
    sem_acentos = unicodedata.normalize("NFKD", texto.lower())
    return re.sub(r"([aou])e", r"\1", "".join(c for c in sem_acentos if c.isalnum()))


def _nome_nos_tokens(tokens: List[str], abreviado: str) -> set:
    """Leituras de ["mpetshi", "perricard", "giovanni"] como "Mpetshi Perricard G.".

    O apelido fica como está na lista; o que sobra tem de corresponder às iniciais, uma a uma.
    """
    partes = abreviado.split()
    n = len(partes)
    while n > 1 and partes[n - 1].endswith("."):
        n -= 1
    apelido, abreviaturas = " ".join(partes[:n]), " ".join(partes[n:])
    iniciais = [_letras(i) for i in re.split(r"[.\s-]+", abreviaturas) if i]
    if not iniciais:
        return set()
    ligacao = "-" if "-" in abreviaturas else " "   # "Struff J-L." -> "Struff Jan-Lennard"
    leituras = set()
    for i in range(len(tokens)):
        for j in range(i + 1, len(tokens) + 1):
            proprios = tokens[:i] + tokens[j:]
            if (_letras("".join(tokens[i:j])) == _letras(apelido) and len(proprios) == len(iniciais)
                    and all(p.startswith(ini) for p, ini in zip(proprios, iniciais))):
                leituras.add(f"{apelido} {ligacao.join(p.capitalize() for p in proprios)}")
    return leituras


def nomes_do_endereco(href: str, casa: str, fora: str) -> Optional[Tuple[str, str]]:
    """Nomes completos a partir do endereço do jogo, na forma de ler_nomes_jogo, sem mais pedidos.

    ".../shelton-ben-ruud-casper/<id>/" com "Shelton B." e "Ruud C." -> ("Shelton Ben", "Ruud Casper").
    None se houver dúvida: nomes a mais, um ano, ou mais do que uma leitura possível.
    """
    partes = href.strip("/").split("/")
    if len(partes) < 2:
        return None
    tokens = partes[-2].split("-")
    leituras = {(a, b) for k in range(1, len(tokens))
                for a in _nome_nos_tokens(tokens[:k], casa)
                for b in _nome_nos_tokens(tokens[k:], fora)}
    return leituras.pop() if len(leituras) == 1 else None


def ler_nomes_jogo(html: str) -> Tuple[Optional[str], Optional[str]]:
    """Nomes completos ("Auger-Aliassime Felix") da página de um jogo: casa e fora, por ordem."""
    soup = BeautifulSoup(html, "lxml")
    nomes = []
    for a in soup.select('a[href*="/tennis/player/"]'):
        nome = " ".join(a.get_text(" ", strip=True).split())
        if nome and nome not in nomes:
            nomes.append(nome)
    if len(nomes) < 2:
        return None, None
    return nomes[0], nomes[1]


def converter_nome(nome: str, lookup_path: Optional[str] = None) -> str:
    """'Auger-Aliassime Felix' -> 'Felix Auger Aliassime' (último token passa para a frente).

    É a mesma conversão que se fazia aos nomes do TennisExplorer, para o name_lookup.csv e os
    nomes já publicados continuarem a bater certo.
    """
    nome = " ".join((nome or "").split())
    partes = nome.split(" ")
    if len(partes) >= 2:
        primeiro = partes[-1]
        nome = primeiro + " " + " ".join(partes[:-1])
    nome = nome.strip().replace("-", " ")
    return apply_name_lookup(nome, lookup_path)


class BetExplorerClient:
    """Pedidos ao BetExplorer com sessão, ritmo, novas tentativas e cache dos nomes por jogo."""

    def __init__(self, timeout: int = 15, lookup_path: Optional[str] = None):
        self.timeout = timeout
        self.lookup_path = lookup_path
        self.session = requests.Session()
        self.session.headers.update(HEADERS)
        self._nomes: Dict[str, Tuple[str, str]] = {}
        self._ultimo_pedido: Optional[float] = None
        self._desistiu: Optional[str] = None  # motivo, depois de esgotar as tentativas

    def _pedir(self, url: str) -> requests.Response:
        """Um pedido, nunca a menos de PAUSA do anterior."""
        if self._ultimo_pedido is not None:
            falta = self._ultimo_pedido + PAUSA - time.monotonic()
            if falta > 0:
                time.sleep(falta)
        try:
            return self.session.get(url, timeout=self.timeout)
        finally:
            self._ultimo_pedido = time.monotonic()

    def html(self, url: str) -> str:
        """HTML da página. Depois de uma recusa definitiva, os pedidos seguintes falham logo."""
        if self._desistiu:
            raise BetExplorerIndisponivel(self._desistiu)
        for espera in (*ESPERAS, None):
            pedida = 0
            try:
                resposta = self._pedir(url)
                if resposta.status_code not in CODIGOS_A_REPETIR:
                    resposta.raise_for_status()
                    return resposta.text
                motivo = f"HTTP {resposta.status_code} em {url}"
                retry_after = resposta.headers.get("Retry-After", "")
                pedida = int(retry_after) if retry_after.isdigit() else 0
            except (requests.ConnectionError, requests.Timeout) as e:
                motivo = f"{type(e).__name__} em {url}"
            if espera is None or pedida > ESPERA_MAXIMA:
                break
            espera = max(espera, pedida)
            logger.warning(f"⏳ BetExplorer: {motivo}. Nova tentativa daqui a {espera}s")
            time.sleep(espera)
        self._desistiu = motivo
        raise BetExplorerIndisponivel(motivo)

    def jogos_do_dia(self, dia: date, pagina: str = "next") -> List[JogoLista]:
        url = url_dia(pagina, dia)
        logger.info(f"📅 URL sendo acessada: {url}")
        try:
            html = self.html(url)
        except requests.HTTPError as e:  # 403, 404...
            raise BetExplorerIndisponivel(str(e)) from e
        # a tabela existe mesmo nos dias sem jogos ATP; sem ela, a página não é a lista
        if "table-main" not in html:
            raise BetExplorerIndisponivel(f"página sem a tabela de jogos: {url}")
        try:
            return ler_lista(html, dia)
        except Exception as e:  # a página mudou de formato
            logger.exception("Erro ao ler a lista de jogos")
            raise BetExplorerIndisponivel(f"lista de jogos ilegível: {e}") from e

    def nomes_completos(self, jogo: JogoLista) -> Tuple[str, str]:
        """Nomes já convertidos e corrigidos pelo name_lookup; 'Unknown' se a página desse jogo falhar.

        Vêm do endereço do jogo; a página só é pedida quando ele não chega. Se o BetExplorer
        deixar de responder, sai BetExplorerIndisponivel.
        """
        if jogo.href not in self._nomes:
            try:
                casa, fora = (nomes_do_endereco(jogo.href, jogo.casa, jogo.fora)
                              or ler_nomes_jogo(self.html(BASE_URL + jogo.href)))
            except BetExplorerIndisponivel:
                raise
            except requests.RequestException as e:
                logger.warning(f"Erro ao ler os nomes de {jogo.href}: {e}")
                casa = fora = None
            self._nomes[jogo.href] = (
                converter_nome(casa, self.lookup_path) if casa else "Unknown",
                converter_nome(fora, self.lookup_path) if fora else "Unknown",
            )
        return self._nomes[jogo.href]

    def close(self):
        self.session.close()
