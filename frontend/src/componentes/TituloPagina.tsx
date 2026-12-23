import type { ReactNode } from 'react';
import e from './TituloPagina.module.css';

export function TituloPagina({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
    return (
        <div className={e.titulo}>
            <div>
                <h1>{titulo}</h1>
                {texto ? <p>{texto}</p> : null}
            </div>
            {children}
        </div>
    );
}
