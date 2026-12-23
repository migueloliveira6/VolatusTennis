import { useState } from 'react';
import { Botao } from '../componentes/Botao';
import { Icone } from '../componentes/Icone';
import { DialogoIphone } from './DialogoIphone';
import type { useInstalar } from './useInstalar';

/** `texto` é a classe do rótulo, que o cabeçalho esconde quando não há espaço. */
export function BotaoInstalar({ como, texto }: { como: NonNullable<ReturnType<typeof useInstalar>>; texto?: string }) {
    const [aberto, setAberto] = useState(false);
    const iphone = como.modo === 'iphone';
    return (
        <>
            <Botao principal aria-label="Instalar a app" aria-haspopup={iphone ? 'dialog' : undefined}
                onClick={() => (como.modo === 'iphone' ? setAberto(true) : void como.instalar())}>
                <Icone nome="instalar" /><span className={texto}>Instalar</span>
            </Botao>
            {aberto ? <DialogoIphone aoFechar={() => setAberto(false)} /> : null}
        </>
    );
}
