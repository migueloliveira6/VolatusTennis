import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cor, cssDosTokens, quebra, series } from './tokens';

const ler = (caminho: string) => readFileSync(new URL(caminho, import.meta.url), 'utf8');

function luminancia(hex: string): number {
    const [r, g, b] = [1, 3, 5].map(i => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a: string, b: string): number {
    const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
    return (x + 0.05) / (y + 0.05);
}

describe('contraste WCAG AA', () => {
    const fundos = [cor.fundo, cor.painel, cor.elevado];
    test.each(['texto', 'secundario', 'apagado', 'acento', 'ganho', 'perda'] as const)('%s lê-se em todos os fundos', t => {
        for (const f of fundos) expect(contraste(cor[t], f)).toBeGreaterThanOrEqual(4.5);
    });
    test('no lado do vencedor', () => {
        expect(contraste(cor.texto, cor.zona)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(cor.apagado, cor.zona)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(cor.acento, cor.zona)).toBeGreaterThanOrEqual(3); // só letra grande
    });
    test('texto sobre o acento, séries e superfícies', () => {
        expect(contraste(cor.tinta, cor.acento)).toBeGreaterThanOrEqual(4.5);
        for (const s of series) expect(contraste(s, cor.painel)).toBeGreaterThanOrEqual(3);
        for (const p of [cor.pisoRapido, cor.terra, cor.relva]) {
            for (const f of [cor.fundo, cor.painel]) expect(contraste(p, f)).toBeGreaterThanOrEqual(3);
        }
    });
});

test('os tokens viram variáveis CSS', () => {
    const css = cssDosTokens();
    expect(css).toMatch(/^:root\{.*\}$/);
    for (const parte of ['--cor-linha-suave:#3a351d', '--serie-1:#d9793b', '--espaco-16:16px', '--canto-painel:10px']) {
        expect(css).toContain(parte);
    }
});

test('manifesto e theme-color usam a cor de fundo', () => {
    const manifesto = JSON.parse(ler('../public/site.webmanifest'));
    expect(manifesto.theme_color).toBe(cor.fundo);
    expect(manifesto.background_color).toBe(cor.fundo);
    expect(ler('../index.html')).toContain(`<meta name="theme-color" content="${cor.fundo}">`);
});

describe('nenhum CSS escreve cores, letra ou espaços à mão', () => {
    // lidos do disco: o Vitest não devolve os módulos CSS como texto
    const pasta = new URL('./', import.meta.url);
    const ficheiros = readdirSync(pasta, { recursive: true, encoding: 'utf8' })
        .filter(nome => nome.endsWith('.css') && nome !== 'fontes.css')
        .map(nome => nome.replaceAll('\\', '/'));
    test('há ficheiros para verificar', () => expect(ficheiros.length).toBeGreaterThan(5));
    test.each(ficheiros)('%s', nome => {
        const limpo = ler(`./${nome}`).replace(/\/\*[\s\S]*?\*\//g, '');
        expect(limpo.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi) ?? []).toEqual([]);
        const erros = [...limpo.matchAll(/(?:^|[;{\s])(font|font-size|padding[\w-]*|margin[\w-]*|gap|row-gap|column-gap|border-radius)\s*:\s*([^;}]+)/g)]
            .filter(([, propriedade, valor]) => /\d+(\.\d+)?px/.test(valor!.replace(/-?\b[123](\.5)?px/g, '')) || (propriedade!.startsWith('font') && /\d(rem|vw)/.test(valor!)))
            .map(([, propriedade, valor]) => `${propriedade}: ${valor}`);
        expect(erros).toEqual([]);
        for (const [, px] of limpo.matchAll(/@media[^{]*?(?:max|min)-width:\s*(\d+)px/g)) expect(Object.values(quebra)).toContain(Number(px));
    });
});
