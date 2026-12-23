import { useEffect, useState, useSyncExternalStore } from 'react';
import { Botao } from '../componentes/Botao';
import e from './Avisos.module.css';
import { registarServiceWorker } from './registo';

const seguirLigacao = (avisar: () => void) => {
    window.addEventListener('online', avisar);
    window.addEventListener('offline', avisar);
    return () => {
        window.removeEventListener('online', avisar);
        window.removeEventListener('offline', avisar);
    };
};

/** Avisos da app no fundo do ecrã: falta de ligação e versão nova. */
export function Avisos() {
    const ligado = useSyncExternalStore(seguirLigacao, () => navigator.onLine);
    const [atualizar, setAtualizar] = useState<() => void>();
    useEffect(() => registarServiceWorker(funcao => setAtualizar(() => funcao)), []);
    return (
        <div className={e.avisos} role="status">
            {ligado ? null : <p className={e.aviso}>Sem ligação: a mostrar os últimos dados guardados.</p>}
            {atualizar ? <p className={e.aviso}>Há uma versão nova do site. <Botao principal onClick={atualizar}>Atualizar</Botao></p> : null}
        </div>
    );
}
