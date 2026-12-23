import { SEPARADORES, type Separador } from '../separadores';
import { Icone } from './Icone';
import e from './Cabecalho.module.css';
import { teclasDeSeparador } from './teclasDeSeparador';

interface Props {
    ativo: Separador;
    aoEscolher: (separador: Separador) => void;
    /** O rato ou o foco passou por cima: dá para adiantar o código do separador. */
    aoAproximar: (separador: Separador) => void;
}

export function Separadores({ ativo, aoEscolher, aoAproximar }: Props) {
    return (
        <div className={e.separadores} role="tablist" aria-label="Secções do site">
            {SEPARADORES.map(({ id, nome }, i) => (
                <button key={id} type="button" role="tab" id={`tabbtn-${id}`} className={e.separador}
                    aria-selected={id === ativo} aria-controls={`tab-${id}`} tabIndex={id === ativo ? 0 : -1}
                    onClick={() => aoEscolher(id)} onPointerEnter={() => aoAproximar(id)} onFocus={() => aoAproximar(id)}
                    onKeyDown={teclasDeSeparador(i, SEPARADORES.length, novo => aoEscolher(SEPARADORES[novo]!.id))}>
                    <Icone nome={id} className={e.icone} tamanho={22} />
                    <span>{nome}</span>
                </button>
            ))}
        </div>
    );
}
