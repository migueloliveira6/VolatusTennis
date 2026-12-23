import { Seccao } from '../../componentes/Painel';
import type { Ficha, Grupo } from '../../regras/estilos';
import { milhares, percentagem } from '../../regras/formato';
import e from './ListaGrupos.module.css';

export function ListaGrupos({ grupos, jogador }: { grupos: Grupo[]; jogador: Ficha | null }) {
    if (!grupos.length) return null;
    const maximo = Math.max(1, ...grupos.flatMap(g => g.porEpoca.map(p => p.n)));
    const anos = grupos[0]!.porEpoca;
    return (
        <Seccao titulo={`Os ${grupos.length} grupos`}>
            <p className={e.nota}>A linha mostra as épocas em cada grupo, de {anos[0]?.ano} a {anos.at(-1)?.ano}, todas na mesma escala.</p>
            <ul>
                {grupos.map(g => {
                    const doJogador = jogador?.grupos.includes(g.id);
                    return (
                        <li key={g.id} className={doJogador ? `${e.grupo} ${e.doJogador}` : e.grupo} data-teste="grupo">
                            <div>
                                <h3>Grupo {g.id}: {g.nome}</h3>
                                {doJogador ? <small>Tem épocas de {jogador!.nome}</small> : null}
                                {g.exemplos.length ? <small>Ex.: {g.exemplos.join(', ')}</small> : null}
                            </div>
                            <div><b>{milhares(g.epocas)}</b> <small>épocas ({percentagem(g.parte)})</small></div>
                            <Evolucao pontos={g.porEpoca} maximo={maximo} />
                            <div>
                                <p><span>Acima da média:</span> {g.acima.join(', ').toLowerCase()}</p>
                                <p><span>Abaixo da média:</span> {g.abaixo.join(', ').toLowerCase()}</p>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </Seccao>
    );
}

const [LARGURA, ALTURA] = [200, 48];

function Evolucao({ pontos, maximo }: { pontos: Grupo['porEpoca']; maximo: number }) {
    const passo = LARGURA / Math.max(1, pontos.length - 1);
    const linha = pontos.map((p, i) => `${(i * passo).toFixed(1)},${(ALTURA - 1 - (p.n / maximo) * (ALTURA - 3)).toFixed(1)}`).join(' ');
    return (
        <svg className={e.linha} viewBox={`0 0 ${LARGURA} ${ALTURA}`} preserveAspectRatio="none" role="img"
            aria-label={`Épocas por ano: ${pontos.map(p => `${p.ano}, ${p.n}`).join('; ')}`}>
            <line x1="0" y1={ALTURA - 0.5} x2={LARGURA} y2={ALTURA - 0.5} vectorEffect="non-scaling-stroke" />
            <polyline points={linha} vectorEffect="non-scaling-stroke" />
        </svg>
    );
}
