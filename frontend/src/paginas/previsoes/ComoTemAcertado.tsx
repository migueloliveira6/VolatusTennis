import type { GlobalJson, PrevisaoAvaliada } from '../../dados/tipos';
import { useRecurso } from '../../dados/useRecurso';
import { dataCurta, milhares, percentagem } from '../../regras/formato';
import { porData } from '../../regras/historico';
import e from './ComoTemAcertado.module.css';

/** Dias com poucos jogos: o espaço livre mostra como o modelo tem acertado. Sem estes dados, não aparece. */
export function ComoTemAcertado() {
    const global = useRecurso<GlobalJson>('analytics/global_stats.json');
    const historico = useRecurso<PrevisaoAvaliada[]>('analytics/track_record.json');
    if (global.estado !== 'pronto' || historico.estado !== 'pronto') return null;
    const ultimas = porData(historico.dados).slice(0, 5);
    return (
        <section className={e.bloco} aria-labelledby="titulo-acertos">
            <div className={e.topo}><h2 id="titulo-acertos">Como o modelo tem acertado</h2><a href="#historico">Ver histórico</a></div>
            <div className={e.corpo}>
                <p className={e.taxa}>
                    <b>{percentagem(global.dados.accuracy)}</b>
                    <span>de acerto em {milhares(global.dados.total_predictions)} previsões avaliadas</span>
                </p>
                <ul className={e.lista}>
                    {ultimas.map(p => (
                        <li key={`${p.date} ${p.p1} ${p.p2}`}>
                            <time dateTime={p.date}>{dataCurta(p.date)}</time>
                            <span><b>{p.pick}</b> <small>vs {p.pick === p.p1 ? p.p2 : p.p1}</small></span>
                            <span className={e.confianca}>{percentagem(p.conf)}</span>
                            <span className={p.correct ? e.ganho : e.perda}>{p.correct ? '✓ Acertou' : '✗ Falhou'}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
