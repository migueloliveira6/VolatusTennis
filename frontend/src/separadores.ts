import type { NomeIcone } from './componentes/Icone';

export const SEPARADORES = [
    { id: 'previsoes', nome: 'Previsões' },
    { id: 'estatisticas', nome: 'Estatísticas' },
    { id: 'historico', nome: 'Histórico' },
    { id: 'clustering', nome: 'Estilos' },
] as const satisfies { id: NomeIcone; nome: string }[];

export type Separador = (typeof SEPARADORES)[number]['id'];

/** O separador indicado no endereço, ou null se o hash não for de nenhum. */
export function separadorDoHash(hash: string): Separador | null {
    return SEPARADORES.find(s => `#${s.id}` === hash)?.id ?? null;
}
