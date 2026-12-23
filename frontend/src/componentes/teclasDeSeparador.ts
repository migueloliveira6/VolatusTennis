import type { KeyboardEvent } from 'react';

/** Padrão WAI-ARIA Tabs: setas, Home e End escolhem o separador e levam o foco. */
export function teclasDeSeparador(indice: number, total: number, escolher: (novo: number) => void) {
    return (evento: KeyboardEvent<HTMLElement>) => {
        const alvos: Record<string, number> = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: total - 1 };
        const alvo = alvos[evento.key];
        if (alvo === undefined) return;
        evento.preventDefault();
        const novo = (alvo + total) % total;
        escolher(novo);
        evento.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role=tab]')[novo]?.focus();
    };
}
