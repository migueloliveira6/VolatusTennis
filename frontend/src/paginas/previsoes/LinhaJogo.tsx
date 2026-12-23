import { useId, useState } from 'react';
import { Campo } from '../../componentes/Campo';
import { Icone } from '../../componentes/Icone';
import { SimboloSuperficie } from '../../componentes/SimboloSuperficie';
import type { JogoVista } from '../../regras/previsoes';
import { Factos } from './Factos';
import e from './LinhaJogo.module.css';

function Lado({ nome, prob, odd, vencedor }: { nome: string; prob: string; odd: string; vencedor: boolean }) {
    return (
        <span className={vencedor ? `${e.lado} ${e.vencedor}` : e.lado} data-teste="lado">
            <span className={e.nome}>
                {vencedor ? <><Icone nome="certo" /><span className="so-leitor">Previsão do modelo: </span></> : null}
                <span data-teste="nome">{nome}</span>
            </span>
            <span className={e.odd} data-teste="odd"><span className={e.rotuloOdd}>odd </span>{odd}</span>
            <span className={e.prob} data-teste="prob">{prob}</span>
        </span>
    );
}

/** Um jogo da lista: o campo em miniatura, a aposta e, ao abrir, os pormenores. */
export function LinhaJogo({ jogo, comTorneio }: { jogo: JogoVista; comTorneio: boolean }) {
    const [aberto, setAberto] = useState(false);
    const idDetalhe = useId();
    const comValor = jogo.valor > 0;
    return (
        <article className={e.jogo} aria-label={`${jogo.p1} contra ${jogo.p2}`}>
            {comTorneio ? (
                <div className={e.torneio}><SimboloSuperficie chave={jogo.superficie.chave} />{jogo.torneio} · {jogo.superficie.nome}</div>
            ) : null}
            <button type="button" className={e.linha} aria-expanded={aberto} aria-controls={aberto ? idDetalhe : undefined} onClick={() => setAberto(a => !a)}>
                <span className={e.mini}>
                    <Campo prob1={jogo.prob1} primeiroGanha={jogo.primeiroGanha} implicita={comValor ? jogo.implicita : null} tamanho="linha" />
                    <Lado nome={jogo.p1} prob={jogo.prob1Texto} odd={jogo.odd1} vencedor={jogo.primeiroGanha} />
                    <Lado nome={jogo.p2} prob={jogo.prob2Texto} odd={jogo.odd2} vencedor={!jogo.primeiroGanha} />
                </span>
                <span className={e.aposta}>{comValor ? <><b>Stake {jogo.stakeTexto}</b> ROI {jogo.roiTexto}</> : 'Sem valor'}</span>
                <Icone nome="seta" className={e.seta} />
            </button>
            {aberto ? <div id={idDetalhe} className={e.detalhe}><Factos jogo={jogo} comStake /></div> : null}
        </article>
    );
}
