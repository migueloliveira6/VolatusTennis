import type { ReactNode } from 'react';
import e from './Filtro.module.css';

export const BarraFiltros = ({ children }: { children: ReactNode }) => <div className={e.barra}>{children}</div>;

export const Filtros = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
    <div className={e.filtros} role="group" aria-label={rotulo}>{children}</div>
);

export function Filtro({ nome, n, ativo, aoClicar }: { nome: string; n: number; ativo: boolean; aoClicar: () => void }) {
    return <button type="button" className={e.filtro} aria-pressed={ativo} onClick={aoClicar}>{nome} <small>{n}</small></button>;
}

interface EscolhaProps<T extends string> {
    rotulo: string;
    valor: T;
    opcoes: readonly (readonly [T, string])[];
    aoMudar: (valor: T) => void;
}

export function Escolha<T extends string>({ rotulo, valor, opcoes, aoMudar }: EscolhaProps<T>) {
    return (
        <label className={e.escolha}>
            {rotulo}
            <select value={valor} onChange={evento => aoMudar(evento.target.value as T)}>
                {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
            </select>
        </label>
    );
}
