import { useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { Seccao } from '../../componentes/Painel';
import type { PrevisaoAvaliada } from '../../dados/tipos';
import { porData, verLinha } from '../../regras/historico';
import e from './TabelaJogos.module.css';

const POR_PAGINA = 50;
const classes = (...nomes: (string | false | undefined)[]) => nomes.filter(Boolean).join(' ');

/** Os papéis ARIA estão escritos porque, no telemóvel, o CSS deixa de a mostrar como tabela. */
export function TabelaJogos({ linhas }: { linhas: PrevisaoAvaliada[] }) {
    const [ate, setAte] = useState(POR_PAGINA);
    const visiveis = porData(linhas).slice(0, ate);
    return (
        <Seccao titulo="Jogo a jogo">
            <p className={e.contagem} role="status">
                {linhas.length ? `A mostrar ${visiveis.length} de ${linhas.length} previsões` : 'Nenhuma previsão corresponde aos filtros.'}
            </p>
            {linhas.length ? (
                <table className={e.tabela} role="table">
                    <thead role="rowgroup">
                        <tr role="row">
                            {['Data', 'Jogo', 'Previsão', 'Resultado'].map(t => <th key={t} role="columnheader" scope="col">{t}</th>)}
                            {['Odd', 'Stake', 'Lucro'].map(t => <th key={t} role="columnheader" scope="col" className={e.numero}>{t}</th>)}
                        </tr>
                    </thead>
                    <tbody role="rowgroup">{visiveis.map(p => <Linha key={`${p.date} ${p.p1} ${p.p2}`} previsao={p} />)}</tbody>
                </table>
            ) : null}
            {visiveis.length < linhas.length ? <div className={e.mais}><Botao principal onClick={() => setAte(n => n + POR_PAGINA)}>Mostrar mais</Botao></div> : null}
        </Seccao>
    );
}

function Linha({ previsao }: { previsao: PrevisaoAvaliada }) {
    const l = verLinha(previsao);
    const semAposta = !l.tom && e.semAposta;
    return (
        <tr role="row">
            <td role="cell" className={e.data}>{l.data}<span className={e.soTelemovel}> · {l.onde}</span></td>
            <td role="cell" className={e.jogo}><b>{l.jogo}</b><small className={e.soComputador}>{l.onde}</small></td>
            <td role="cell" className={e.previsao}>{l.previsao}<span className={e.soTelemovel}>{` · odd\u00a0${l.odd}`}</span></td>
            <td role="cell" className={e.resultado}><b className={l.certo ? e.ganho : e.perda}>{l.resultado}</b><small>{l.parciais}</small></td>
            <td role="cell" className={classes(e.numero, e.soComputador)}>{l.odd}</td>
            <td role="cell" className={classes(e.numero, e.stake, semAposta)}><span className={e.soTelemovel}>stake </span>{l.stake}</td>
            <td role="cell" className={classes(e.numero, e.lucro, semAposta)}><b className={l.tom && e[l.tom]}>{l.lucro}</b></td>
        </tr>
    );
}
