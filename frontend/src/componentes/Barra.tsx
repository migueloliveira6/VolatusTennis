import type { ReactNode } from 'react';
import e from './Barra.module.css';

interface Props {
    rotulo: string;
    /** De 0 a 100; null deixa a barra vazia. */
    valor: number | null;
    texto: string;
    apoio?: string;
    /** Traço por cima da barra, de 0 a 100. */
    marca?: number | null;
}

export const ListaBarras = ({ children }: { children: ReactNode }) => <ul className={e.lista}>{children}</ul>;

export function Barra({ rotulo, valor, texto, apoio, marca = null }: Props) {
    return (
        <li className={e.linha} data-teste="barra">
            <span>{rotulo}</span>
            <span className={e.calha} aria-hidden="true">
                {valor === null ? null : <span className={e.cheia} style={{ width: `${valor}%` }} />}
                {marca === null ? null : <span className={e.marca} style={{ left: `${marca}%` }} />}
            </span>
            <span className={e.valor}>{texto}</span>
            {apoio ? <small>{apoio}</small> : null}
        </li>
    );
}

export const LegendaBarras = ({ barra, marca }: { barra: string; marca: string }) => (
    <p className={e.legenda}><span><i />{barra}</span><span><i className={e.traco} />{marca}</span></p>
);
