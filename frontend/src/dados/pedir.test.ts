import { afterEach, expect, test, vi } from 'vitest';
import { pedir } from './pedir';

afterEach(() => vi.unstubAllGlobals());
const json = (dados: unknown) => new Response(JSON.stringify(dados));

test('dois pedidos ao mesmo ficheiro fazem um só fetch', async () => {
    const fetch = vi.fn(async () => json([1]));
    vi.stubGlobal('fetch', fetch);
    expect(await Promise.all([pedir('a.json'), pedir('a.json')])).toEqual([[1], [1]]);
    await pedir('a.json');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/a.json');
});

test('um 404 com HTML é erro e a tentativa seguinte volta a pedir', async () => {
    const respostas = [new Response('<!DOCTYPE html>', { status: 404 }), json({ ok: true })];
    const fetch = vi.fn(async () => respostas.shift()!);
    vi.stubGlobal('fetch', fetch);
    await expect(pedir('b.json')).rejects.toThrow('b.json: HTTP 404');
    expect(await pedir('b.json')).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
});

test('JSON inválido também não fica guardado', async () => {
    const respostas = [new Response('<html>'), json(1)];
    vi.stubGlobal('fetch', vi.fn(async () => respostas.shift()!));
    await expect(pedir('c.json')).rejects.toThrow();
    expect(await pedir('c.json')).toBe(1);
});

test('com validade, pede outra vez o que for antigo; se falhar, fica o que havia', async () => {
    vi.useFakeTimers();
    const respostas = [json('ontem'), new Response('', { status: 404 }), json('hoje')];
    const fetch = vi.fn(async () => respostas.shift()!);
    vi.stubGlobal('fetch', fetch);
    expect(await pedir('d.json')).toBe('ontem');
    vi.advanceTimersByTime(599_999);
    expect(await pedir('d.json', 600_000)).toBe('ontem');
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await expect(pedir('d.json', 600_000)).rejects.toThrow('HTTP 404');
    expect(await pedir('d.json')).toBe('ontem');
    expect(await pedir('d.json', 600_000)).toBe('hoje');
    vi.useRealTimers();
});
