import type { CSSProperties } from 'react';
import { Campo, limiteDasOdds } from '../../componentes/Campo';
import { Icone } from '../../componentes/Icone';
import { SimboloSuperficie } from '../../componentes/SimboloSuperficie';
import { percentagem } from '../../regras/formato';
import type { JogoVista } from '../../regras/previsoes';
import e from './Destaque.module.css';
import { Factos } from './Factos';

interface LadoProps { nome: string; prob: number; probTexto: string; odd: string; vencedor: boolean }

function Lado({ nome, prob, probTexto, odd, vencedor }: LadoProps) {
    return (
        <div className={vencedor ? `${e.lado} ${e.vencedor}` : e.lado} style={{ '--prob': prob } as CSSProperties} data-teste="lado">
            <span className={e.previsao}>{vencedor ? <><Icone nome="certo" />Previsão do modelo</> : null}</span>
            <span className={e.nome} data-teste="nome">{nome}</span>
            <span className={e.prob} data-teste="prob">{probTexto.slice(0, -1)}<small>%</small></span>
            <span className={e.odd} data-teste="odd">Odd {odd}</span>
        </div>
    );
}

/** Abaixo desta percentagem, o lado do adversário é estreito demais para o nome e os números. */
const LADO_MINIMO = 26;

/** O texto fica do lado da régua onde há mais espaço. */
const naRegua = (x: number): CSSProperties => (x > 50 ? { right: `${100 - x}%` } : { left: `${x}%` });

export function Destaque({ jogo, unico }: { jogo: JogoVista; unico: boolean }) {
    const comValor = jogo.valor > 0;
    const cabe = Math.min(jogo.prob1, jogo.prob2) >= LADO_MINIMO;
    const classes = [e.destaque, unico ? '' : e.curto, cabe ? '' : e.porBaixo].filter(Boolean).join(' ');
    return (
        <article className={classes} aria-label={unico ? 'Jogo do dia' : 'Jogo em destaque'}>
            <div className={e.topo}>
                <SimboloSuperficie chave={jogo.superficie.chave} />
                <h2>{jogo.torneio} · {jogo.superficie.nome}</h2>
                {unico ? null : <p>Em destaque: o jogo {comValor ? 'com valor ' : ''}em que o modelo tem mais confiança</p>}
            </div>
            <div className={e.arena}>
                <Campo prob1={jogo.prob1} primeiroGanha={jogo.primeiroGanha} implicita={comValor ? jogo.implicita : null} tamanho={cabe ? 'grande' : 'faixa'} />
                <Lado nome={jogo.p1} prob={jogo.prob1} probTexto={jogo.prob1Texto} odd={jogo.odd1} vencedor={jogo.primeiroGanha} />
                <Lado nome={jogo.p2} prob={jogo.prob2} probTexto={jogo.prob2Texto} odd={jogo.odd2} vencedor={!jogo.primeiroGanha} />
            </div>
            <div className={e.regua} aria-hidden="true">
                {comValor && jogo.implicita !== null
                    ? <span style={naRegua(limiteDasOdds(jogo.implicita, jogo.primeiroGanha))}>Limite das odds: {percentagem(jogo.implicita, 0)}</span>
                    : <span className={e.modelo} style={naRegua(jogo.prob1)}>Modelo: {percentagem(jogo.confianca)}</span>}
            </div>
            <div className={e.fundo}>
                {comValor
                    ? <div className={e.aposta} data-teste="aposta">Stake sugerido <b>{jogo.stakeTexto}</b>da banca</div>
                    : <div className={`${e.aposta} ${e.semAposta}`} data-teste="aposta"><b>Sem aposta</b>{jogo.implicita === null ? 'Ainda não há odds' : 'As odds não compensam'}</div>}
                <div className={e.detalhe}><Factos jogo={jogo} comStake={false} /></div>
            </div>
        </article>
    );
}
