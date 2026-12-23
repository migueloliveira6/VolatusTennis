import type { ReactNode } from 'react';
import e from './Vazio.module.css';

export function Vazio({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
    return <div className={e.vazio}><h2>{titulo}</h2><p>{texto}</p>{children}</div>;
}
