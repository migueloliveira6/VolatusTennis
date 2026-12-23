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
    /** Rótulo por cima do campo, em vez de ao lado. */
    emColuna?: boolean;
}

const classeEscolha = (emColuna?: boolean) => (emColuna ? `${e.escolha} ${e.emColuna}` : e.escolha);

export function Escolha<T extends string>({ rotulo, valor, opcoes, aoMudar, emColuna }: EscolhaProps<T>) {
    return (
        <label className={classeEscolha(emColuna)}>
            {rotulo}
            <select className={e.controlo} value={valor} onChange={evento => aoMudar(evento.target.value as T)}>
                {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
            </select>
        </label>
    );
}

export function Pesquisa({ rotulo, valor, sugestao, aoMudar }: { rotulo: string; valor: string; sugestao: string; aoMudar: (v: string) => void }) {
    return (
        <label className={classeEscolha(true)}>
            {rotulo}
            <input type="search" className={e.controlo} value={valor} placeholder={sugestao} autoComplete="off" onChange={evento => aoMudar(evento.target.value)} />
        </label>
    );
}

export function Visto({ rotulo, ativo, aoMudar }: { rotulo: string; ativo: boolean; aoMudar: (v: boolean) => void }) {
    return <label className={e.visto}><input type="checkbox" checked={ativo} onChange={evento => aoMudar(evento.target.checked)} />{rotulo}</label>;
}
