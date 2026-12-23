// Abre o site antigo no Chrome, com os dados congelados, e guarda em tests/esperado.json
// tudo o que ele mostra: é a referência com que se comparam as regras e as páginas novas.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FRONTEND, iniciar } from '../tests/servidor.mjs';

const DIAS = ['2026-06-22', '2026-10-20', '2026-12-16', '2026-11-24'];
const browser = await chromium.launch({ channel: 'chrome' });

/** Corre `ler` numa página nova do site antigo e devolve o resultado. */
async function visitar({ dia = '2026-10-20', separador, pronto }, ler) {
    const servidor = await iniciar({ casca: join(FRONTEND, '.antigo'), dia });
    const contexto = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'pt-PT' });
    const pagina = await contexto.newPage();
    await pagina.goto(`${servidor.url}#${separador}`);
    await pagina.waitForFunction(pronto);
    const resultado = await pagina.evaluate(ler);
    await contexto.close();
    await servidor.fechar();
    return resultado;
}

const previsoes = dia => visitar({
    dia, separador: 'previsoes',
    pronto: () => document.getElementById('predictions').getAttribute('aria-busy') === 'false',
}, () => {
    const texto = (el, s) => el.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    const caixa = document.getElementById('predictions');
    const vazio = caixa.querySelector('.empty');
    if (vazio) return { semJogos: { titulo: texto(vazio, 'h2'), texto: texto(vazio, 'p') } };

    const chave = c => [...c.querySelectorAll('.mx-name > span:last-child')].map(n => n.textContent).join(' | ');
    const jogos = {};
    for (const grupo of caixa.querySelectorAll('.grp')) {
        for (const c of grupo.nextElementSibling.children) {
            const linhas = [...c.querySelectorAll('.mx-row')];
            const factos = [...c.querySelectorAll('.mx-facts dd')].map(d => d.textContent.trim());
            jogos[chave(c)] = {
                torneio: grupo.childNodes[1].textContent.trim(),
                superficie: texto(grupo, 'small').split(' · ')[0],
                odds: linhas.map(l => texto(l, '.mx-odd')),
                probs: linhas.map(l => texto(l, '.mx-prob')),
                vencedor: linhas.findIndex(l => l.classList.contains('win')) + 1,
                comValor: c.classList.contains('has-value'),
                elo: factos[0], confrontos: factos[1], stake: factos[2], roi: factos[3],
                nota: texto(c, '.mx-note'),
            };
        }
    }
    const chips = () => [...document.querySelectorAll('#tournamentChips button')];
    const nomeChip = b => b.childNodes[0].textContent;
    const torneios = chips().slice(1).map(b => ({ nome: nomeChip(b), n: Number(texto(b, 'small')) }));
    const casos = [];
    const clicar = nome => chips().find(b => nomeChip(b) === nome).click();
    for (const ordem of ['tourney', 'conf', 'value']) {
        const select = document.getElementById('sortSelect');
        select.value = ordem;
        select.dispatchEvent(new Event('change'));
        for (const soValor of [false, true]) {
            if (soValor) clicar('Só com valor');
            for (const { nome } of torneios) {
                clicar(nome);
                const kpi = id => document.getElementById(id).textContent;
                const grelhas = [...caixa.querySelectorAll('.mx-grid')];
                casos.push({
                    filtro: { torneio: nome === 'Todos' ? 'all' : nome, soValor, ordem },
                    kpis: { jogos: kpi('totalMatches'), comValor: kpi('valueCount'), confianca: kpi('avgConfidence'), roi: kpi('avgRoi') },
                    grupos: grelhas.map(g => ({
                        torneio: g.previousElementSibling?.classList.contains('grp') ? g.previousElementSibling.childNodes[1].textContent.trim() : null,
                        jogos: [...g.children].map(chave),
                    })),
                });
            }
            clicar('Todos');
            if (soValor) clicar('Só com valor');
        }
    }
    return { comValor: Number(texto(chips()[0], 'small')), torneios, jogos, casos };
});

const historico = () => visitar({
    separador: 'historico', pronto: () => window.trackLoaded === true,
}, () => {
    const el = id => document.getElementById(id);
    const mudar = (id, valor) => {
        if (id === 'tr-bets') el(id).checked = valor; else el(id).value = valor;
        el(id).dispatchEvent(new Event(id === 'tr-player' ? 'input' : 'change'));
    };
    const inicial = { 'tr-period': 'all', 'tr-tourney': 'all', 'tr-surface': 'all', 'tr-conf': '0', 'tr-player': '', 'tr-bets': false };
    const opcoes = id => [...el(id).options].map(o => o.value).filter(v => v !== 'all');
    const filtros = [
        {}, { 'tr-period': '30' }, { 'tr-period': '90' }, { 'tr-conf': '60' }, { 'tr-conf': '70' }, { 'tr-conf': '80' },
        { 'tr-bets': true }, { 'tr-player': 'alcaraz' }, { 'tr-player': 'xpto' }, { 'tr-bets': true, 'tr-conf': '70' },
        ...opcoes('tr-tourney').map(v => ({ 'tr-tourney': v })), ...opcoes('tr-surface').map(v => ({ 'tr-surface': v })),
    ];
    const dados = id => { const g = Chart.getChart(id); return g && { rotulos: g.data.labels, series: g.data.datasets.map(d => d.data) }; };
    const casos = filtros.map(f => {
        const filtro = { ...inicial, ...f };
        for (const [id, valor] of Object.entries(filtro)) mudar(id, valor);
        const contagem = el('tr-count').textContent;
        const primeiras = el('tr-body').children.length;
        while (!el('tr-more').hidden) el('tr-more').click();
        return {
            filtro: {
                periodo: filtro['tr-period'] === 'all' ? 'all' : Number(filtro['tr-period']), torneio: filtro['tr-tourney'],
                superficie: filtro['tr-surface'], confMin: Number(filtro['tr-conf']), jogador: filtro['tr-player'], soApostas: filtro['tr-bets'],
            },
            kpis: ['total', 'acc', 'bets', 'roi', 'profit', 'drawdown'].map(k => el(`tr-kpi-${k}`).textContent),
            contagem, primeiras,
            linhas: [...el('tr-body').children].map(tr => [...tr.children].map(td => td.textContent)),
            banca: dados('trBankrollChart') ?? null,
            calibracao: dados('trCalibrationChart'),
        };
    });
    return { torneios: opcoes('tr-tourney'), superficies: opcoes('tr-surface'), casos };
});

const estatisticas = () => visitar({
    separador: 'estatisticas',
    pronto: () => window.statsLoaded === true && Chart.getChart('eloTrendsChart') && document.querySelector('.player-card'),
}, () => {
    const dados = id => { const g = Chart.getChart(id); return { rotulos: g.data.labels, series: g.data.datasets.map(d => ({ nome: d.label, valores: d.data })) }; };
    const top10 = {};
    for (const aba of document.querySelectorAll('.surface-tab')) {
        aba.click();
        top10[aba.dataset.surface] = [...document.querySelectorAll('.player-card')].map(c => ({
            nome: c.querySelector('.player-name-card').textContent,
            elo: c.querySelector('.player-elo').childNodes[0].textContent,
            largura: parseInt(c.querySelector('.player-bar i').style.width, 10),
        }));
    }
    return {
        kpis: Object.fromEntries(['accuracy', 'total-preds', 'correct', 'wrong'].map(k => [k, document.getElementById(`kpi-${k}`).textContent])),
        porMes: dados('accuracyTrendChart'), porFaixa: dados('confidenceChart'), top10, elo: dados('eloTrendsChart'),
    };
});

const estilos = () => visitar({
    separador: 'clustering', pronto: () => window.clusteringLoaded === true,
}, async () => {
    const texto = id => document.getElementById(id).textContent.trim();
    const limpo = el => el.textContent.replace(/\s+/g, ' ').trim();
    const dados = id => { const g = Chart.getChart(id); return { rotulos: g.data.labels, series: g.data.datasets.map(d => ({ nome: d.label, valores: d.data })) }; };
    const ler = () => ({
        resumo: [...document.querySelectorAll('.player-summary-card')].map(c => ({
            titulo: limpo(c.querySelector('h4')), valor: limpo(c.querySelector('.summary-value')), nota: limpo(c.querySelector('.cluster-meta-subtitle')),
        })),
        perfil: dados('clusterRadarChart'),
        nuvem: Chart.getChart('clusterScatterChart').data.datasets.map(d => ({ nome: d.label, n: d.data.length })),
    });
    const todos = ler();
    const caixa = document.getElementById('playerSearch');
    caixa.value = 'Jannik Sinner';
    caixa.dispatchEvent(new Event('input'));
    caixa.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    return {
        kpis: Object.fromEntries(['total-players', 'total-seasons', 'total-clusters', 'top-style', 'best-method', 'best-method-meta',
            'largest-size', 'largest-share', 'best-score'].map(k => [k, texto(`cluster-${k}`)])),
        cartoes: [...document.querySelectorAll('.cluster-card')].map(c => ({
            grupo: Number(limpo(c.querySelector('.cluster-badge')).slice(1)), estilo: limpo(c.querySelector('.cluster-style')),
            tamanho: limpo(c.querySelector('small')), caracteristicas: [...c.querySelectorAll('.chip')].map(limpo),
            exemplos: c.querySelector('.cluster-meta-subtitle')?.textContent.replace('Exemplos: ', '').split(', ') ?? [],
        })),
        distribuicao: [...document.querySelectorAll('#style-breakdown .cluster-meta-card')].map(c => ({
            estilo: limpo(c.querySelector('h3')), n: limpo(c.querySelector('.cluster-meta-value')), parte: limpo(c.querySelector('.cluster-meta-subtitle')),
        })),
        tamanhos: dados('clusterDistributionChart'), porEpoca: dados('clusterTrendChart'),
        casos: { all: todos, 'Jannik Sinner': ler() },
    };
});

const [dias, hist, est, sty] = await Promise.all([Promise.all(DIAS.map(previsoes)), historico(), estatisticas(), estilos()]);
await browser.close();
const esperado = { previsoes: Object.fromEntries(DIAS.map((d, i) => [d, dias[i]])), historico: hist, estatisticas: est, estilos: sty };
writeFileSync(join(FRONTEND, 'tests', 'esperado.json'), `${JSON.stringify(esperado)}\n`);

for (const [dia, p] of Object.entries(esperado.previsoes)) console.log(dia, p.semJogos ?? p.casos[0].kpis);
for (const c of hist.casos) console.log(JSON.stringify(c.filtro), c.kpis.join(' '), '|', c.contagem);
console.log(est.kpis, est.elo.rotulos.length, sty.kpis, sty.casos['Jannik Sinner'].nuvem);
