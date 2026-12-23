import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import { FRONTEND, iniciar } from './servidor.mjs';

export const NOVO = join(FRONTEND, 'dist');
export const ANTIGO = join(FRONTEND, '.antigo');
const CAPTURAS = join(FRONTEND, 'tests', 'capturas');
type Servidor = Awaited<ReturnType<typeof iniciar>>;

/** Cada teste tem o seu servidor, com o site novo e os dados congelados. */
export const test = base.extend<{ servidor: Servidor }>({
    servidor: async ({}, usar) => {
        const servidor = await iniciar({ casca: NOVO });
        await usar(servidor);
        await servidor.fechar();
    },
});
export { expect };

/** Defeitos de aspeto que se podem medir: transbordo, texto cortado ou sobreposto, alvos pequenos. */
function procurarDefeitos() {
    const defeitos: string[] = [];
    const largura = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > largura) defeitos.push(`a página tem ${document.documentElement.scrollWidth}px em ${largura}px`);

    const textos: { no: Text; el: Element; r: DOMRect; fixo: boolean }[] = [];
    const nos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nos.nextNode()) {
        const no = nos.currentNode as Text;
        const el = no.parentElement!;
        if (!no.data.trim() || el.closest('.so-leitor, #abertura, noscript, script, style, option') || !el.checkVisibility({ visibilityProperty: true })) continue;
        const cadeia: Element[] = [];
        for (let pai: Element | null = el; pai; pai = pai.parentElement) cadeia.push(pai);
        const fixo = cadeia.some(p => ['fixed', 'sticky'].includes(getComputedStyle(p).position));
        // a primeira caixa que corta ou deixa rolar o conteúdo
        const corte = cadeia.find(p => getComputedStyle(p).overflowX !== 'visible' && getComputedStyle(p).display !== 'inline');
        const rola = corte && ['auto', 'scroll'].includes(getComputedStyle(corte).overflowX);
        const limite = corte?.getBoundingClientRect();
        const alcance = document.createRange();
        alcance.selectNodeContents(no);
        for (const r of alcance.getClientRects()) {
            if (r.width < 1) continue;
            textos.push({ no, el, r, fixo });
            if (rola) continue;
            const esq = Math.max(0, limite?.left ?? 0);
            const dir = Math.min(largura, limite?.right ?? largura);
            if (r.left < esq - 1 || r.right > dir + 1) defeitos.push(`texto cortado: "${no.data.trim()}"`);
        }
    }
    // a caixa de uma letra é mais alta do que o desenho: compara-se só o miolo
    const miolo = (r: DOMRect) => ({ cima: r.top + r.height * 0.28, baixo: r.bottom - r.height * 0.28 });
    textos.sort((a, b) => a.r.top - b.r.top);
    textos.forEach((a, i) => {
        for (const b of textos.slice(i + 1)) {
            if (b.r.top > a.r.bottom) break;
            if (a.no === b.no || a.fixo || b.fixo) continue;
            const [ma, mb] = [miolo(a.r), miolo(b.r)];
            if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(ma.baixo, mb.baixo) - Math.max(ma.cima, mb.cima) > 1) {
                defeitos.push(`textos sobrepostos: "${a.no.data.trim()}" e "${b.no.data.trim()}"`);
            }
        }
    });
    // a rede do campo não pode atravessar nomes nem números
    for (const rede of document.querySelectorAll('[data-teste=rede]')) {
        const r = rede.getBoundingClientRect();
        const jogo = rede.closest('article');
        for (const t of textos) {
            if (!jogo?.contains(t.el)) continue;
            const m = miolo(t.r);
            if (t.r.left < r.right && t.r.right > r.left && m.cima < r.bottom && m.baixo > r.top) defeitos.push(`a rede atravessa "${t.no.data.trim()}"`);
        }
    }
    const minimo = largura <= 860 ? 44 : 40;
    for (const alvo of document.querySelectorAll('button, select, input, summary, [role=tab], [role=option]')) {
        if (!alvo.checkVisibility()) continue;
        const caixa = (alvo.matches('input[type=checkbox]') ? alvo.closest('label') ?? alvo : alvo).getBoundingClientRect();
        if (caixa.height < minimo - 0.5 || caixa.width < minimo - 0.5) defeitos.push(`alvo de ${Math.round(caixa.width)}×${Math.round(caixa.height)}: "${alvo.textContent.trim() || alvo.id}"`);
    }
    return [...new Set(defeitos)];
}

/** Defeitos de aspeto da página como está. */
export const defeitos = async (page: Page) => {
    await page.evaluate(() => document.fonts.ready);
    return page.evaluate(procurarDefeitos);
};

/** Guarda a captura em tests/capturas/ e falha com erros de acessibilidade ou defeitos de aspeto. */
export async function verificarAspeto(page: Page, nome: string) {
    await expect(page.locator('#abertura')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    mkdirSync(CAPTURAS, { recursive: true });
    await page.screenshot({ path: join(CAPTURAS, `${nome}.png`), fullPage: true, style: '* { content-visibility: visible !important; }' });
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect.soft(violations.map(v => `${v.id}: ${v.nodes.map(n => `${n.target} ${n.any[0]?.message ?? ''}`).slice(0, 3).join(' | ')}`), nome).toEqual([]);
    expect.soft(await page.evaluate(procurarDefeitos), nome).toEqual([]);
}
