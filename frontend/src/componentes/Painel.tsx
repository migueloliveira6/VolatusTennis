import { useId, type ReactNode } from 'react';
import e from './Painel.module.css';

interface Props { titulo: string; nota?: string; children: ReactNode }

/** Caixa com título, para um gráfico ou uma lista. */
export function Painel({ titulo, nota, children }: Props) {
    const id = useId();
    return (
        <section className={e.painel} aria-labelledby={id}>
            <h2 id={id}>{titulo}</h2>
            {nota ? <p className={e.nota}>{nota}</p> : null}
            {children}
        </section>
    );
}

/** Parte da página, com título maior e sem caixa. */
export function Seccao({ titulo, children }: Omit<Props, 'nota'>) {
    const id = useId();
    return <section className={e.seccao} aria-labelledby={id}><h2 id={id}>{titulo}</h2>{children}</section>;
}

/** Dois painéis lado a lado, o maior à esquerda (ou à direita, com `invertida`). */
export const DuasColunas = ({ invertida, children }: { invertida?: boolean; children: ReactNode }) => (
    <div className={invertida ? `${e.duas} ${e.invertida}` : e.duas}>{children}</div>
);
