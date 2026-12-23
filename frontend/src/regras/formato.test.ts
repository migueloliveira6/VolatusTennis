import { describe, expect, test } from 'vitest';
import { comSinal, dataCompleta, dataCurta, dataLonga, hojeIso, milhares, numero, odd, percentagem, superficie } from './formato';

describe('números', () => {
    test('decimais com vírgula e o arredondamento do site antigo', () => {
        expect(numero(62.45, 1)).toBe((62.45).toFixed(1).replace('.', ','));
        expect(numero(1.005, 2)).toBe('1,00');
        expect(percentagem(64.54, 2)).toBe('64,54%');
    });
    test('milhares com espaço inseparável', () => {
        expect(milhares(2259)).toBe('2\u00a0259');
        expect(milhares(15233)).toBe('15\u00a0233');
        expect(milhares(801)).toBe('801');
    });
    test('sinal só quando não é zero', () => {
        expect(comSinal(11.3)).toBe('+11,3%');
        expect(comSinal(-5, 2)).toBe('-5,00%');
        expect(comSinal(0)).toBe('0,0%');
        expect(comSinal(-0, 2)).toBe('0,00%');
        expect(comSinal(-0.001, 2)).toBe('0,00%');
    });
    test('odd inválida é um traço', () => {
        for (const v of [null, undefined, '', 'x', 0, -1]) expect(odd(v)).toBe('–');
        expect(odd(1.5)).toBe('1,50');
        expect(odd('2.25')).toBe('2,25');
    });
});

describe('datas lidas por partes', () => {
    test('formatos', () => {
        expect(dataLonga('2026-12-16')).toBe('16 de dezembro');
        expect(dataLonga('2026-03-01')).toBe('1 de março');
        expect(dataCompleta('2026-12-16')).toBe('16/12/2026');
        expect(dataCurta('2026-12-16')).toBe('16/12');
        expect(dataCompleta('')).toBe('');
    });
    test('hoje é o dia local, mesmo perto da meia-noite', () => {
        expect(hojeIso(new Date(2026, 11, 23, 0, 5))).toBe('2026-12-23');
        expect(hojeIso(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02');
    });
});

test('superfícies em português; desconhecida aparece como vem', () => {
    expect(superficie('Hard')).toEqual({ chave: 'rapido', nome: 'Piso rápido' });
    expect(superficie('Clay')).toEqual({ chave: 'terra', nome: 'Terra batida' });
    expect(superficie('grass')).toEqual({ chave: 'relva', nome: 'Relva' });
    expect(superficie('Carpet')).toEqual({ chave: null, nome: 'Carpet' });
    expect(superficie(null)).toEqual({ chave: null, nome: '–' });
});
