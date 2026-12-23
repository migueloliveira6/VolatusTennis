from player_names import ResolvedorNomes, chave_nome, mesmo_jogador


def test_key_ignores_case_accents_punctuation_and_order():
    assert chave_nome('Felix Auger-Aliassime') == chave_nome('Felix Auger Aliassime')
    assert chave_nome("Christopher O'Connell") == chave_nome('Christopher Oconnell')
    assert chave_nome('Alex de Minaur') == chave_nome('Alex De Minaur')
    assert chave_nome('Yunchaokete Bu') == chave_nome('Bu Yunchaokete')
    assert chave_nome('Soonwoo Kwon') == chave_nome('Soon Woo Kwon')
    assert chave_nome('Rafaël Nadal') == chave_nome('Rafael Nadal')
    assert chave_nome(None) == ''
    assert not mesmo_jogador('Taylor Fritz', 'Holger Rune')


def test_resolver_returns_known_name_only_when_unique():
    r = ResolvedorNomes(['Felix Auger-Aliassime', 'Jan-Lennard Struff', 'Alex de Minaur'])
    assert r.resolver('Felix Auger Aliassime') == 'Felix Auger-Aliassime'
    assert r.resolver('Jan Lennard Struff') == 'Jan-Lennard Struff'
    assert r.resolver('Alex de Minaur') == 'Alex de Minaur'
    assert r.resolver('Jogador Novo') == 'Jogador Novo'      # desconhecido: fica como veio

    # dois nomes conhecidos com as mesmas letras -> não escolhe
    ambiguo = ResolvedorNomes(['Ab Cd', 'Cd Ab'])
    assert ambiguo.resolver('Abcd') == 'Abcd'
