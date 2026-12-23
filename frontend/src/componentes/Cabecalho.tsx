import type { ComponentProps } from 'react';
import { TELEGRAM } from '../ligacoes';
import { BotaoInstalar } from '../pwa/BotaoInstalar';
import { useInstalar } from '../pwa/useInstalar';
import { LigacaoBotao } from './Botao';
import e from './Cabecalho.module.css';
import { Icone } from './Icone';
import { Separadores } from './Separadores';

export function Cabecalho(props: ComponentProps<typeof Separadores>) {
    const instalar = useInstalar();
    return (
        <header className={e.topo}>
            <div className={e.dentro}>
                <a className={e.marca} href="#previsoes" aria-label="VolatusTennis: previsões do dia">
                    <img src="/img/logo-mark.webp" width="40" height="40" alt="" />
                    <span>VOLATUS<b>TENNIS</b></span>
                </a>
                <Separadores {...props} />
                {/* com os dois botões, no telemóvel só cabem os símbolos */}
                <div className={instalar ? `${e.acoes} ${e.apertadas}` : e.acoes}>
                    <LigacaoBotao href={TELEGRAM} aria-label="Receber as previsões no canal do Telegram (abre noutra janela)">
                        <Icone nome="telegram" /><span className={e.texto}>Telegram</span>
                    </LigacaoBotao>
                    {instalar ? <BotaoInstalar como={instalar} texto={e.texto} /> : null}
                </div>
            </div>
        </header>
    );
}
