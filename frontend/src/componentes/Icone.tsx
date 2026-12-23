const DESENHOS = {
    previsoes: <><circle cx="12" cy="12" r="9" /><path d="M5.2 6.2c3 2.6 3 9 0 11.6M18.8 6.2c-3 2.6-3 9 0 11.6" /></>,
    estatisticas: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
    historico: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    clustering: <><circle cx="7" cy="16" r="2.5" /><circle cx="16" cy="8" r="2.5" /><circle cx="17.5" cy="17" r="1.5" /><circle cx="8" cy="7" r="1.5" /></>,
    telegram: <><path d="M21 4 3 11l6 2.5 2 6 3-4 4 3 3-14.5Z" /><path d="m9 13.5 8-6" /></>,
    instalar: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />,
    certo: <path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth="3" />,
    seta: <path d="m6 9 6 6 6-6" />,
    fechar: <path d="M6 6l12 12M18 6 6 18" />,
} as const;

export type NomeIcone = keyof typeof DESENHOS;

export function Icone({ nome, className, tamanho = 18 }: { nome: NomeIcone; className?: string; tamanho?: number }) {
    return (
        <svg className={className} width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
            {DESENHOS[nome]}
        </svg>
    );
}
