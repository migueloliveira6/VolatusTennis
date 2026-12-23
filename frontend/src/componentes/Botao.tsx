import type { ComponentProps } from 'react';
import e from './Botao.module.css';

type Aspeto = { principal?: boolean };
const classe = (principal?: boolean) => (principal ? `${e.botao} ${e.principal}` : e.botao);

export function Botao({ principal, ...resto }: Aspeto & ComponentProps<'button'>) {
    return <button type="button" className={classe(principal)} {...resto} />;
}

/** Ligação externa com aspeto de botão. */
export function LigacaoBotao({ principal, ...resto }: Aspeto & ComponentProps<'a'>) {
    return <a className={classe(principal)} target="_blank" rel="noopener" {...resto} />;
}
