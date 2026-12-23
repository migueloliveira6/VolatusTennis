import { Botao } from './Botao';
import e from './EstadoPainel.module.css';

interface Props {
    estado: 'a-carregar' | 'erro' | 'vazio';
    mensagem: string;
    aoRepetir?: () => void;
}

/** Caixa de estado de um separador ou de uma parte dele. */
export function EstadoPainel({ estado, mensagem, aoRepetir }: Props) {
    return (
        <div className={estado === 'erro' ? `${e.caixa} ${e.erro}` : e.caixa} role={estado === 'erro' ? 'alert' : 'status'}>
            {estado === 'a-carregar' ? <span className={e.espera} aria-hidden="true" /> : null}
            <span>{mensagem}</span>
            {aoRepetir ? <Botao principal onClick={aoRepetir}>Tentar de novo</Botao> : null}
        </div>
    );
}
