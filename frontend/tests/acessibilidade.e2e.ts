import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test, verificarAspeto } from './ajudas';

const SEPARADORES = ['previsoes', 'estatisticas', 'historico', 'clustering'] as const;

async function abrir(page: Page, url: string, separador: string) {
    await page.goto(`${url}#${separador}`);
    await expect(page.locator('#abertura')).toHaveCount(0);
    await expect(page.locator(`#tab-${separador} h1`)).toBeVisible();
    await expect(page.locator(`#tab-${separador} [aria-busy=true]`)).toHaveCount(0);
}

/** O elemento com foco: o que é, se o foco se vê e se está à vista. */
function focado() {
    const el = document.activeElement!;
    if (el === document.body) return null;
    const alvo = el.matches('input[type=checkbox]') ? el.closest('label') ?? el : el;
    const r = alvo.getBoundingClientRect();
    const contorno = [el, alvo].some(a => {
        const s = getComputedStyle(a);
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;
    });
    const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1);
    const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 1), innerHeight - 1);
    const porCima = document.elementFromPoint(x, y);
    const visivel = r.width > 0 && r.bottom > 0 && r.top < innerHeight && !!porCima && (alvo.contains(porCima) || porCima.contains(alvo));
    const numero = [...document.querySelectorAll('*')].indexOf(el);
    return { numero, nome: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`, contorno, visivel };
}

for (const separador of SEPARADORES) {
    for (const [largura, altura] of [[1440, 900], [390, 844]] as const) {
        test(`${separador} a ${largura}px: só com o teclado, o foco vê-se sempre e segue a ordem da página`, async ({ page, servidor }) => {
            await page.setViewportSize({ width: largura, height: altura });
            await abrir(page, servidor.url, separador);
            const passos: NonNullable<ReturnType<typeof focado>>[] = [];
            for (let i = 0; i < 45; i++) {
                await page.keyboard.press('Tab');
                const passo = await page.evaluate(focado);
                if (!passo || passo.numero === passos[0]?.numero) break;
                passos.push(passo);
            }
            expect(passos.length).toBeGreaterThan(4);
            expect(passos.filter(p => !p.contorno).map(p => p.nome), 'sem contorno').toEqual([]);
            expect(passos.filter(p => !p.visivel).map(p => p.nome), 'tapados ou fora do ecrã').toEqual([]);
            expect(passos.map(p => p.numero)).toEqual(passos.map(p => p.numero).sort((a, b) => a - b));
        });
    }

    test(`${separador}: zoom de 200% e de 400%`, async ({ page, servidor }) => {
        await page.setViewportSize({ width: 720, height: 450 }); // 1440×900 a 200%
        await abrir(page, servidor.url, separador);
        await verificarAspeto(page, `zoom200-${separador}`);
        await page.setViewportSize({ width: 320, height: 256 }); // 1280×1024 a 400%
        await verificarAspeto(page, `zoom400-${separador}`);
    });

    test(`${separador}: estrutura, espaçamento de texto e movimento reduzido`, async ({ page, servidor }) => {
        await abrir(page, servidor.url, separador);
        await expect(page.locator('h1:visible')).toHaveCount(1);
        expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
        const { violations } = await new AxeBuilder({ page }).withTags(['best-practice', 'wcag22aa']).analyze();
        expect.soft(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).slice(0, 3).join(' | ')}`)).toEqual([]);
        // WCAG 1.4.12: quem aumenta o espaçamento não pode perder texto
        await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
        const cortados = await page.evaluate(() => [...document.querySelectorAll('h1, h2, h3, p, dt, dd, button, a, td, li, label')].filter(el =>
            el.checkVisibility() && !el.matches('.so-leitor') && getComputedStyle(el).overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent!.slice(0, 40)));
        expect(cortados).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
}
