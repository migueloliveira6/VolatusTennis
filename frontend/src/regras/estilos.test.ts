import { describe, expect, test } from 'vitest';
import { comum, esperado } from '../../tests/referencia';
import type { EstilosJson } from '../dados/tipos';
import { distribuicao, ficha, lerGrupos, nomeCaracteristica, nomesJogadores, nuvem, perfil, procurar } from './estilos';

const d = comum<EstilosJson>('analytics/clustering_dashboard.json.gz');
const antigo = esperado.estilos;
const grupos = lerGrupos(d);

test('grupos iguais aos cartões do site antigo, com as características em português', () => {
    expect(grupos.map(g => ({
        grupo: g.id,
        estilo: g.nome,
        tamanho: `${g.epocas} jogadores · ${g.parte}% do total`,
        caracteristicas: [...g.acima.map(c => `+ ${c}`), ...g.abaixo.map(c => `- ${c}`)],
    }))).toEqual(antigo.cartoes.map(c => ({
        grupo: c.grupo,
        estilo: c.estilo,
        tamanho: c.tamanho,
        caracteristicas: c.caracteristicas.map(t => `${t.slice(0, 2)}${nomeCaracteristica(t.slice(2))}`),
    })));
    expect(grupos.reduce((s, g) => s + g.epocas, 0)).toBe(15233);
    expect(grupos[2]).toMatchObject({ id: 2, nome: 'All-Court', epocas: 3666, parte: 24.1 });
});

test('até 4 exemplos por grupo, sem repetir nomes', () => {
    grupos.forEach((g, i) => {
        expect(new Set(g.exemplos).size).toBe(g.exemplos.length);
        expect(g.exemplos.length).toBeLessThanOrEqual(4);
        expect(g.exemplos).toEqual(expect.arrayContaining([...new Set(antigo.cartoes[i]!.exemplos)]));
    });
    expect(grupos[2]!.exemplos).toEqual(['Tallon Griekspoor', 'Aslan Karatsev', 'Andrea Arnaboldi', 'Guilherme Clezar']);
    // o Python escreve entre aspas os nomes com apóstrofo
    const [primeiro] = d.cluster_distribution;
    const comApostrofo = { ...d, cluster_distribution: [{ ...primeiro!, representatives: `[{'player_name': "David O'Hare", 'season': 2014}]` }] };
    expect(lerGrupos(comApostrofo)[0]!.exemplos).toEqual(["David O'Hare"]);
});

test('épocas por ano e distribuição de estilos', () => {
    expect(grupos.map(g => g.porEpoca.map(p => p.n))).toEqual(antigo.porEpoca.series.map(s => s.valores));
    expect(grupos[0]!.porEpoca.map(p => p.ano)).toEqual(antigo.porEpoca.rotulos);
    expect(distribuicao(d).map(e => ({ estilo: e.nome, n: String(e.epocas), parte: `${e.parte}% dos jogadores` }))).toEqual(antigo.distribuicao);
});

describe.each(Object.keys(antigo.casos))('jogador: %s', nome => {
    const jogador = nome === 'all' ? null : nome;
    const caso = antigo.casos[nome]!;

    test('perfil e mapa', () => {
        const { linhas } = perfil(d, jogador);
        expect(linhas.map(l => l.nome)).toEqual(caso.perfil.rotulos.map(nomeCaracteristica));
        expect(linhas.map(l => l.valor)).toEqual(caso.perfil.series[0]!.valores);
        const { todos, destacados } = nuvem(d, jogador);
        expect([todos.length, destacados.length]).toEqual(caso.nuvem.map(n => n.n));
    });
});

test.each(Object.keys(antigo.casos).filter(nome => nome !== 'all'))('ficha de %s', nome => {
    const f = ficha(d, nome)!;
    const [quem, tipo, superficie, vitorias] = antigo.casos[nome]!.resumo;
    expect(quem!.nota).toBe(`${f.temporadas} registos · ${f.temporadas} temporadas`);
    expect(f.estilo).toBe(tipo!.valor);
    expect(f.vitorias).toBe(vitorias!.valor.replace('.', ',').replace('--', '–'));
    expect(`clusters vistos: ${f.grupos.join(', ')}`).toBe(superficie!.nota);
});

test('títulos e tamanhos', () => {
    expect(perfil(d, 'Jannik Sinner').titulo).toBe('Perfil do grupo de Jannik Sinner');
    expect(perfil(d, null).titulo).toBe('Perfil do grupo 0: Serve Bot');
    expect(perfil(d, null).linhas).toHaveLength(17);
    expect(nuvem(d, null).todos).toHaveLength(15233);
    expect(nuvem(d, 'Jannik Sinner').destacados).toHaveLength(9);
    expect(ficha(d, 'Jannik Sinner')).toEqual({ nome: 'Jannik Sinner', estilo: 'All-Court', vitorias: '77,6%', superficie: 'Piso rápido', temporadas: 9, grupos: [2, 5] });
    expect(ficha(d, 'Ninguém')).toBeNull();
});

test('os pontos do mapa vêm por ordem de x, senão o Chart.js corta o gráfico', () => {
    for (const lista of Object.values(nuvem(d, 'Jannik Sinner'))) {
        expect(lista.every((p, i) => i === 0 || p.x >= lista[i - 1]!.x)).toBe(true);
    }
    expect(nuvem(d, null).todos.at(-1)!.x).toBe(Math.max(...d.scatter_points.map(p => p.x)));
});

test('pesquisa: até 50 nomes, sem distinguir maiúsculas', () => {
    const nomes = nomesJogadores(d);
    expect(nomes).toHaveLength(4544);
    expect(procurar(nomes, 'a')).toHaveLength(50);
    expect(procurar(nomes, '')).toEqual(nomes.slice(0, 50));
    expect(procurar(nomes, ' SINNER ')).toEqual(nomes.filter(n => n.includes('Sinner')));
    expect(procurar(nomes, 'xyzxyz')).toEqual([]);
});

test('todas as características dos dados têm nome em português', () => {
    const originais = new Set([
        ...Object.values(d.radar_profiles).flatMap(p => p.labels),
        ...d.cluster_distribution.flatMap(g => [...g.top_positive_features, ...g.top_negative_features]),
    ]);
    expect(originais.size).toBe(17);
    for (const c of originais) expect(nomeCaracteristica(c)).not.toBe(c);
    expect(nomeCaracteristica('nova_metrica')).toBe('nova_metrica');
});
