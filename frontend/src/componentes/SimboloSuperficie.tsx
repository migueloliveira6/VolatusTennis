import type { ChaveSuperficie } from '../regras/formato';

const CORES: Record<ChaveSuperficie, string> = {
    rapido: 'var(--cor-piso-rapido)', terra: 'var(--cor-terra)', relva: 'var(--cor-relva)',
};

/** Um campo visto de cima, na cor da superfície. O nome da superfície vai sempre escrito ao lado. */
export function SimboloSuperficie({ chave }: { chave: ChaveSuperficie | null }) {
    return (
        <svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true" style={{ flex: 'none' }}>
            <rect width="30" height="18" rx="2.5" fill={chave ? CORES[chave] : 'var(--cor-linha)'} />
            <path d="M3 3.5h24v11H3zM3 5.6h24M3 12.4h24M15 2v14M9 5.6v6.8M21 5.6v6.8M9 9h12"
                fill="none" stroke="var(--cor-texto)" strokeWidth=".9" />
        </svg>
    );
}
