"""O workflow diário publica os dados e o site em React sem perder o que está no gh-pages."""
import re
import subprocess
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parent.parent
CASCA = ('index.html', 'sw.js', 'site.webmanifest', 'favicon.ico', 'css', 'js', 'img', 'fonts', 'assets')


def _passos():
    """{nome do passo: texto do passo}, pela ordem em que correm."""
    texto = (RAIZ / '.github/workflows/predictions.yml').read_text(encoding='utf-8')
    blocos = texto.split('      - name: ')[1:]
    return {bloco.split('\n', 1)[0].strip(): bloco for bloco in blocos}


@pytest.mark.parametrize('ficheiro', sorted((RAIZ / '.github/workflows').glob('*.yml')), ids=lambda f: f.name)
def test_os_workflows_sao_yaml_valido(ficheiro):
    # um erro de sintaxe faz o GitHub recusar o workflow inteiro: nem as previsões saíam
    workflow = yaml.safe_load(ficheiro.read_text(encoding='utf-8'))
    for trabalho in workflow.get('jobs', {}).values():
        for passo in trabalho['steps']:
            assert ('run' in passo) != ('uses' in passo), passo


def test_as_condicoes_usam_passos_que_existem_e_ja_correram():
    trabalho, = yaml.safe_load((RAIZ / '.github/workflows/predictions.yml').read_text(encoding='utf-8'))['jobs'].values()
    vistos = set()
    for passo in trabalho['steps']:
        usados = set(re.findall(r'steps\.(\w+)\.', str(passo)))
        assert usados <= vistos, (passo.get('name'), usados - vistos)
        vistos.add(passo.get('id'))


def test_os_comandos_sao_bash_valido():
    trabalho, = yaml.safe_load((RAIZ / '.github/workflows/predictions.yml').read_text(encoding='utf-8'))['jobs'].values()
    for passo in trabalho['steps']:
        if 'run' in passo:
            comando = re.sub(r'\$\{\{.*?\}\}', 'x', passo['run'])
            feito = subprocess.run(['bash', '-n'], input=comando.encode('utf-8'), capture_output=True)
            assert feito.returncode == 0, (passo['name'], feito.stderr.decode('utf-8', 'replace'))


def test_publicar_guarda_o_que_ja_esta_no_gh_pages():
    assert 'keep_files: true' in _passos()['Deploy to GitHub Pages']


def test_o_site_e_o_elo_nunca_impedem_a_publicacao_das_previsoes():
    passos = _passos()
    ordem = list(passos)
    novos = ['Atualizar o Top 10 e o ELO', 'Setup Node', 'Compilar o site']
    for nome in novos:
        assert 'continue-on-error: true' in passos[nome], nome
        assert ordem.index('Create dated predictions snapshot') < ordem.index(nome) < ordem.index('Deploy to GitHub Pages')
    assert 'timeout-minutes' in passos['Compilar o site']
    assert '::warning::' in passos["Avisar se o site ou o ELO não foram atualizados"]


def test_so_publica_o_site_se_passar_nas_verificacoes():
    compilar = _passos()['Compilar o site']
    comandos = ['npm ci --ignore-scripts', 'npm run verificar', 'npm run build', 'cp -R dist/. ../docs/']
    posicoes = [compilar.index(comando) for comando in comandos]
    assert posicoes == sorted(posicoes)


def test_repoe_o_elo_publicado_antes_de_gerar():
    passo = _passos()['Atualizar o Top 10 e o ELO']
    assert passo.index('--repor gh-pages-prev/data') < passo.index('gh release download') < passo.index('--db ')


def test_docs_so_tem_dados_e_ficheiros_fixos():
    # o site compilado vem de frontend/; em docs/ ficaria por cima do que está publicado
    assert [nome for nome in CASCA if (RAIZ / 'docs' / nome).exists()] == []
    for nome in ('CNAME', 'robots.txt', 'sitemap.xml'):
        assert (RAIZ / 'docs' / nome).exists(), nome


def test_o_site_nao_leva_dados_nem_ficheiros_do_docs():
    for nome in ('predicts', 'analytics', 'data', 'CNAME', 'robots.txt', 'sitemap.xml'):
        assert not (RAIZ / 'frontend/public' / nome).exists(), nome


def test_sem_o_gh_pages_nao_publica_estatisticas_por_cima_do_historico():
    # se não se conseguiu recuperar o estado, docs/analytics tem os ficheiros velhos do repositório
    passos = _passos()
    assert 'id: publicado' in passos['Checkout gh-pages branch (analytics state)']
    proteger = passos['Proteger o histórico publicado']
    assert "if: steps.publicado.outcome != 'success'" in proteger
    assert 'rm -rf docs/analytics docs/data' in proteger
    assert '::warning::' in proteger
    ordem = list(passos)
    assert ordem.index('Proteger o histórico publicado') == ordem.index('Deploy to GitHub Pages') - 1


def test_os_passos_do_site_nao_ficam_pendurados_nem_veem_o_token_do_telegram():
    passos = _passos()
    for nome in ('Atualizar o Top 10 e o ELO', 'Setup Node', 'Compilar o site'):
        assert 'timeout-minutes' in passos[nome], nome
    compilar = passos['Compilar o site']
    assert "TOKEN_BOT: ''" in compilar and "CHAT_ID: ''" in compilar
    assert 'npm ci --ignore-scripts' in compilar
