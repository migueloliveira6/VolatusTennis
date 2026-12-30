"""Dados do TennisMyLife (TML): descarregar e converter para o esquema da BD.

O TML (https://stats.tennismylife.org) publica CSVs no formato do Sackmann, atualizados todos os dias:
- <ano>.csv                         ATP (desde 1968)
- <ano>_challenger.csv              Challengers (desde 1978)
- atp_quali/<ano>_atp_quali.csv     qualifying ATP (desde 2007)
- ongoing_tourneys.csv / challenger_ongoing_tourneys.csv   torneios da semana em curso
A lista de ficheiros (com a data de alteração) está em /api/data-files.

Licença: uso pessoal, educativo e não comercial (ver README). Os IDs de jogador são os da ATP ("Z355").

Diferenças em relação ao Sackmann, tratadas aqui:
- tourney_level '250'/'500' -> 'A' (os outros códigos G, M, F, D, O, C já são os do Sackmann);
- tourney_date é o dia do jogo (o TML corrigiu os anos antigos no fim de 2026); nos torneios em curso
  e em alguns antigos ainda é o início do torneio (match_policy.sort_matches serve para os dois casos);
- o ID do jogador é texto: vai para winner_tml_id / loser_tml_id.
"""

import json
import logging
import os
import time
from typing import Dict, Iterable, List, Optional

import pandas as pd
import requests

logger = logging.getLogger(__name__)

BASE_URL = "https://stats.tennismylife.org"
LISTA_URL = f"{BASE_URL}/api/data-files"
CACHE_DIR = os.path.join("datasets", "tml")
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; tennis-data-client)"}

# origem -> tournament_type (o qualifying fica como no Sackmann: tipo CHALLENGER, nível do torneio principal)
TIPOS = {"atp": "ATP", "challenger": "CHALLENGER", "quali": "CHALLENGER"}
NIVEIS = {"250": "A", "500": "A"}

COLUNAS_JOGO = [
    "tourney_id", "tourney_name", "surface", "draw_size", "tourney_level", "tourney_date", "match_num",
    "round", "best_of", "minutes",
    "winner_seed", "winner_entry", "winner_name", "winner_hand", "winner_ht", "winner_ioc", "winner_age",
    "winner_rank", "winner_rank_points",
    "loser_seed", "loser_entry", "loser_name", "loser_hand", "loser_ht", "loser_ioc", "loser_age",
    "loser_rank", "loser_rank_points",
    "score",
    "w_ace", "w_df", "w_svpt", "w_1stIn", "w_1stWon", "w_2ndWon", "w_SvGms", "w_bpSaved", "w_bpFaced",
    "l_ace", "l_df", "l_svpt", "l_1stIn", "l_1stWon", "l_2ndWon", "l_SvGms", "l_bpSaved", "l_bpFaced",
]
CHAVE_JOGO = ["tourney_id", "round", "winner_tml_id", "loser_tml_id"]


def ficheiros_necessarios(ano_inicio: int, ano_fim: int) -> Dict[str, str]:
    """{nome do ficheiro no TML: origem} para os anos pedidos e a semana em curso."""
    nomes = {}
    for ano in range(ano_inicio, ano_fim + 1):
        nomes[f"{ano}.csv"] = "atp"
        nomes[f"{ano}_challenger.csv"] = "challenger"
        nomes[f"atp_quali/{ano}_atp_quali.csv"] = "quali"
    nomes["ongoing_tourneys.csv"] = "atp"
    nomes["challenger_ongoing_tourneys.csv"] = "challenger"
    return nomes


def _caminho_cache(nome: str, cache_dir: str) -> str:
    return os.path.join(cache_dir, nome.replace("/", "__"))


def ler_manifest(cache_dir: str) -> dict:
    try:
        with open(os.path.join(cache_dir, "manifest.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return {}


def mtimes_remotos(sessao: Optional[requests.Session] = None) -> Dict[str, dict]:
    """{nome: {'mtime', 'url', ...}} de todos os ficheiros que o TML publica (um pedido)."""
    sessao = sessao or requests.Session()
    resposta = sessao.get(LISTA_URL, headers=HEADERS, timeout=30)
    resposta.raise_for_status()
    return {f["name"]: f for f in resposta.json().get("files", [])}


def descarregar(nomes: Iterable[str], cache_dir: str = CACHE_DIR, offline: bool = False,
                sessao: Optional[requests.Session] = None, pausa: float = 0.3) -> Dict[str, str]:
    """Garante os ficheiros na cache e devolve {nome: caminho local}.

    Só volta a descarregar um ficheiro se a data dele no TML mudou. Ficheiros que o TML não tem
    (ex.: qualifying de um ano sem dados) ficam de fora. Com offline=True usa só a cache.
    """
    os.makedirs(cache_dir, exist_ok=True)
    manifest = ler_manifest(cache_dir)
    nomes = list(nomes)

    if offline:
        return {n: _caminho_cache(n, cache_dir) for n in nomes if os.path.exists(_caminho_cache(n, cache_dir))}

    sessao = sessao or requests.Session()
    remotos = mtimes_remotos(sessao)

    caminhos, novos = {}, 0
    for nome in nomes:
        info = remotos.get(nome)
        caminho = _caminho_cache(nome, cache_dir)
        if info is None:
            logger.debug(f"{nome} não existe no TML")
            continue
        if manifest.get(nome) != info.get("mtime") or not os.path.exists(caminho):
            r = sessao.get(info["url"], headers=HEADERS, timeout=60)
            r.raise_for_status()
            with open(caminho, "wb") as f:
                f.write(r.content)
            manifest[nome] = info.get("mtime")
            novos += 1
            time.sleep(pausa)
        caminhos[nome] = caminho

    with open(os.path.join(cache_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=1, sort_keys=True)
    logger.info(f"TML: {len(caminhos)} ficheiros ({novos} descarregados, {len(caminhos) - novos} da cache)")
    return caminhos


def _data_iso(valor) -> Optional[str]:
    texto = str(valor).split(".")[0].strip()
    if len(texto) == 8 and texto.isdigit():
        return f"{texto[:4]}-{texto[4:6]}-{texto[6:]}"
    if len(texto) == 10 and texto[4] == "-":
        return texto
    return None


def converter(df: pd.DataFrame, origem: str) -> pd.DataFrame:
    """Um CSV do TML -> colunas da tabela matches (+ winner_tml_id/loser_tml_id, indoor)."""
    out = pd.DataFrame({c: df[c] if c in df.columns else None for c in COLUNAS_JOGO})
    out["winner_tml_id"] = df["winner_id"].astype(str).str.strip()
    out["loser_tml_id"] = df["loser_id"].astype(str).str.strip()
    out["indoor"] = df["indoor"] if "indoor" in df.columns else None
    out["tourney_id"] = out["tourney_id"].astype(str)
    nivel = out["tourney_level"].astype(str).str.strip()
    # sem nível (ex.: qualifying de Barcelona 2018) -> 'A', o nível ATP mais comum
    out["tourney_level"] = nivel.where(~nivel.isin(["", "nan", "None"]), "A").replace(NIVEIS)
    if origem == "challenger":
        out["tourney_level"] = "C"
    out["tournament_type"] = TIPOS[origem]
    out["tourney_date"] = out["tourney_date"].map(_data_iso)
    out["surface"] = out["surface"].fillna("Hard").astype(str).str.strip().str.capitalize()
    for lado in ("winner", "loser"):
        out[f"{lado}_name"] = out[f"{lado}_name"].astype(str).str.strip()
    return out


def carregar_jogos(caminhos: Dict[str, str], origens: Dict[str, str], ano_inicio: int,
                   ano_fim: Optional[int] = None) -> pd.DataFrame:
    """Junta os CSVs, converte, filtra os anos e tira duplicados (os 'ongoing' repetem o ficheiro do ano)."""
    partes = []
    # ficheiros anuais primeiro: num duplicado fica a versão do ficheiro do ano
    for nome in sorted(caminhos, key=lambda n: "ongoing" in n):
        df = pd.read_csv(caminhos[nome], low_memory=False)
        if df.empty:
            continue
        partes.append(converter(df, origens[nome]))
    if not partes:
        return pd.DataFrame(columns=COLUNAS_JOGO + ["winner_tml_id", "loser_tml_id", "indoor", "tournament_type"])

    jogos = pd.concat(partes, ignore_index=True)
    jogos = jogos[jogos["tourney_date"].notna() & jogos["winner_tml_id"].ne("nan") & jogos["loser_tml_id"].ne("nan")]
    anos = jogos["tourney_date"].str[:4].astype(int)
    jogos = jogos[(anos >= ano_inicio) & ((anos <= ano_fim) if ano_fim else True)]
    antes = len(jogos)
    jogos = jogos.drop_duplicates(subset=CHAVE_JOGO, keep="first").reset_index(drop=True)
    logger.info(f"TML: {len(jogos)} jogos ({antes - len(jogos)} repetidos entre ficheiros)")
    return jogos


def nomes_canonicos(jogos: pd.DataFrame) -> Dict[str, str]:
    """{tml_id: nome} com o nome mais recente de cada jogador.

    Se dois IDs ficarem com o mesmo nome, o que jogou por último fica com o nome simples e os
    outros passam a "Nome (ID)": o modelo identifica os jogadores pelo nome.
    """
    lados = []
    for lado in ("winner", "loser"):
        lados.append(jogos[["tourney_date", f"{lado}_tml_id", f"{lado}_name"]]
                     .set_axis(["data", "id", "nome"], axis=1))
    todos = pd.concat(lados).sort_values("data", kind="mergesort")
    ultimo = todos.groupby("id").agg(nome=("nome", "last"), data=("data", "last")).reset_index()

    nomes = {}
    for nome, grupo in ultimo.groupby("nome"):
        grupo = grupo.sort_values("data")
        for i, linha in enumerate(grupo.itertuples()):
            nomes[linha.id] = nome if i == len(grupo) - 1 else f"{nome} ({linha.id})"
    return nomes


def aplicar_nomes(jogos: pd.DataFrame, nomes: Dict[str, str]) -> pd.DataFrame:
    out = jogos.copy()
    out["winner_name"] = out["winner_tml_id"].map(nomes).fillna(out["winner_name"])
    out["loser_name"] = out["loser_tml_id"].map(nomes).fillna(out["loser_name"])
    return out


def jogos_tml(ano_inicio: int, ano_fim: int, cache_dir: str = CACHE_DIR,
              offline: bool = False) -> pd.DataFrame:
    """Atalho: descarrega (ou usa a cache), converte e aplica os nomes canónicos."""
    origens = ficheiros_necessarios(ano_inicio, ano_fim)
    caminhos = descarregar(origens, cache_dir=cache_dir, offline=offline)
    jogos = carregar_jogos(caminhos, origens, ano_inicio, ano_fim)
    return aplicar_nomes(jogos, nomes_canonicos(jogos))


def resumo(jogos: pd.DataFrame) -> List[str]:
    """Linhas de relatório: jogos por ano e tipo."""
    tabela = jogos.assign(ano=jogos["tourney_date"].str[:4]).pivot_table(
        index="ano", columns="tournament_type", values="tourney_id", aggfunc="count", fill_value=0)
    return tabela.to_string().splitlines()
