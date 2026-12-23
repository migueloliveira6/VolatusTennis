// Formatos usados em todo o site. Os decimais usam toFixed, como o site antigo: o Intl arredonda
// de outra forma nos casos-limite.

export const TRACO = '–';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function numero(valor: number, casas = 1): string {
    return valor.toFixed(casas).replace('.', ',');
}

export function milhares(valor: number): string {
    return String(Math.round(valor)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
}

export const percentagem = (valor: number, casas = 1): string => `${numero(valor, casas)}%`;

/** Número com sinal. O que arredonda para zero não leva sinal. */
export function sinal(valor: number, casas = 1): string {
    const texto = numero(Math.abs(valor), casas);
    if (Number(valor.toFixed(casas)) === 0) return texto;
    return `${valor > 0 ? '+' : '-'}${texto}`;
}

/** Percentagem com sinal. */
export const comSinal = (valor: number, casas = 1): string => `${sinal(valor, casas)}%`;

/** "2", "2 e 5", "0, 2 e 5". */
export const enumerar = (itens: (string | number)[]): string =>
    itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : itens.join('');

export function odd(valor: unknown): string {
    const n = valor === null || valor === '' ? NaN : Number(valor);
    return n > 0 ? numero(n, 2) : TRACO;
}

// As datas são lidas por partes: new Date('AAAA-MM-DD') é UTC e podia mudar o dia.
export function dataCompleta(iso: string): string {
    const [a, m, d] = String(iso || '').split('-');
    return d ? `${d}/${m}/${a}` : String(iso || '');
}

export const dataCurta = (iso: string): string => dataCompleta(iso).slice(0, 5);

export function dataLonga(iso: string): string {
    const [, m, d] = iso.split('-');
    return `${Number(d)} de ${MESES[Number(m) - 1]}`;
}

export function hojeIso(agora = new Date()): string {
    const partes = [agora.getMonth() + 1, agora.getDate()].map(n => String(n).padStart(2, '0'));
    return `${agora.getFullYear()}-${partes.join('-')}`;
}

export type ChaveSuperficie = 'rapido' | 'terra' | 'relva';
export interface Superficie { chave: ChaveSuperficie | null; nome: string }
const SUPERFICIES: Record<string, Superficie> = {
    hard: { chave: 'rapido', nome: 'Piso rápido' },
    clay: { chave: 'terra', nome: 'Terra batida' },
    grass: { chave: 'relva', nome: 'Relva' },
};

export function superficie(original: string | null | undefined): Superficie {
    return SUPERFICIES[String(original ?? '').toLowerCase()] ?? { chave: null, nome: original || TRACO };
}
