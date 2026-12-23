import type { ComponentProps } from 'react';
import { TELEGRAM } from '../ligacoes';
import { LigacaoBotao } from './Botao';
import e from './Cabecalho.module.css';
import { Icone } from './Icone';
import { Separadores } from './Separadores';

export function Cabecalho(props: ComponentProps<typeof Separadores>) {
    return (
        <header className={e.topo}>
            <div className={e.dentro}>
                <a className={e.marca} href="#previsoes" aria-label="VolatusTennis: previsões do dia">
                    <img src="/img/logo-mark.webp" width="40" height="40" alt="" />
                    <span>VOLATUS<b>TENNIS</b></span>
                </a>
                <Separadores {...props} />
                <div className={e.acoes}>
                    <LigacaoBotao href={TELEGRAM} aria-label="Receber as previsões no canal do Telegram (abre noutra janela)">
                        <Icone nome="telegram" />Telegram
                    </LigacaoBotao>
                </div>
            </div>
        </header>
    );
}
