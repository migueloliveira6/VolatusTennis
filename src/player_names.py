"""Nomes de jogadores vindos de fontes diferentes -> o nome que o modelo conhece.

A BD (TennisMyLife) escreve "Felix Auger-Aliassime", "Christopher O'Connell", "Alex de Minaur".
O BetExplorer (depois de converter_nome e do name_lookup) dá "Felix Auger Aliassime",
"Christopher Oconnell", "Alex De Minaur", e às vezes a ordem dos nomes troca ("Bu Yunchaokete").

`chave_nome` reduz todas estas formas à mesma chave: sem acentos, minúsculas, só letras e
algarismos, por ordem. Ignora espaços, hífens, apóstrofos e a ordem dos nomes. Duas pessoas
diferentes com exatamente as mesmas letras são raríssimas, e o ResolvedorNomes só aceita
uma correspondência única.
"""

import re
import unicodedata
from typing import Dict, Iterable, Optional


def chave_nome(nome) -> str:
    if not isinstance(nome, str):
        return ""
    s = unicodedata.normalize("NFKD", nome)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return "".join(sorted(re.sub(r"[^a-z0-9]", "", s)))


def mesmo_jogador(a, b) -> bool:
    """Dois nomes de fontes diferentes referem o mesmo jogador?"""
    chave = chave_nome(a)
    return bool(chave) and chave == chave_nome(b)


class ResolvedorNomes:
    """Encontra o nome canónico (o que o modelo conhece) de um nome vindo de outra fonte."""

    def __init__(self, nomes_conhecidos: Iterable[str]):
        self.conhecidos = set(nomes_conhecidos)
        self._por_chave: Dict[str, set] = {}
        for nome in self.conhecidos:
            self._por_chave.setdefault(chave_nome(nome), set()).add(nome)

    def resolver(self, nome: Optional[str]) -> Optional[str]:
        """Nome canónico se houver um só candidato; senão o nome tal como veio."""
        if not nome or nome in self.conhecidos:
            return nome
        candidatos = self._por_chave.get(chave_nome(nome), set())
        return next(iter(candidatos)) if len(candidatos) == 1 else nome
