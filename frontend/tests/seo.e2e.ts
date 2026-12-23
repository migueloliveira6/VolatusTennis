import { ANTIGO, expect, test } from './ajudas';

test('o cabeçalho SEO é o do site antigo', async ({ page, servidor }) => {
    const ler = async () => {
        await page.goto(servidor.url);
        return page.evaluate(() => ({
            lingua: document.documentElement.lang,
            titulo: document.title,
            canonical: document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href,
            meta: Object.fromEntries([...document.querySelectorAll('meta[name], meta[property]')]
                .map(m => [m.getAttribute('property') ?? m.getAttribute('name'), m.getAttribute('content')])),
            dados: JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent),
            icones: [...document.querySelectorAll<HTMLLinkElement>('link[rel=icon], link[rel=apple-touch-icon], link[rel=manifest]')].map(l => new URL(l.href).pathname),
        }));
    };
    const novo = await ler();
    servidor.usar({ casca: ANTIGO });
    const antigo = await ler();
    expect(novo.meta['theme-color']).toBe('#141204');
    delete novo.meta['theme-color'];
    delete novo.meta['versao'];
    delete antigo.meta['theme-color'];
    expect(novo).toEqual(antigo);
});
