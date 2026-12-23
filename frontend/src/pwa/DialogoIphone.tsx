import { useEffect, useRef } from 'react';
import { Botao } from '../componentes/Botao';
import e from './DialogoIphone.module.css';

/** O Safari não deixa instalar por botão: explica-se como se faz. */
export function DialogoIphone({ aoFechar }: { aoFechar: () => void }) {
    const dialogo = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const atual = dialogo.current;
        atual?.showModal();
        // fechar pelo elemento devolve o foco ao botão que o abriu
        return () => atual?.close();
    }, []);
    return (
        <dialog ref={dialogo} className={e.dialogo} aria-labelledby="titulo-iphone" onClose={aoFechar}>
            <h2 id="titulo-iphone">Instalar no iPhone</h2>
            <ol>
                <li>No Safari, toque no botão <strong>Partilhar</strong> <span aria-hidden="true">(o quadrado com a seta para cima)</span>.</li>
                <li>Deslize e escolha <strong>Adicionar ao ecrã principal</strong>.</li>
                <li>Toque em <strong>Adicionar</strong>. O VolatusTennis fica no ecrã principal como uma app.</li>
            </ol>
            <p>Se o site estiver aberto noutro browser, abra-o primeiro no Safari.</p>
            <Botao principal onClick={() => dialogo.current?.close()}>Fechar</Botao>
        </dialog>
    );
}
