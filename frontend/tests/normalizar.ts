import { superficie } from '../src/regras/formato';

/** Passa um texto do site antigo para o formato novo: diferenças 1 e 2 da especificação, e mais nenhuma. */
export function normalizar(texto: string): string {
    const limpo = texto.trim();
    if (superficie(limpo).chave) return superficie(limpo).nome;
    if (limpo === '--') return '–';
    return limpo
        .replace(/(\d)\.(\d)/g, '$1,$2')
        .replace(/(^|[^\d])[+-](0(?:,0+)?%)/g, '$1$2')
        .replace(/\b(\d{2})-(\d{2,3}%)/g, '$1–$2');
}
