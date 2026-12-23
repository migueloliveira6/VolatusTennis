import e from './LinhaKpi.module.css';

export interface Kpi { rotulo: string; valor: string; tom?: 'ganho' | 'perda' }

/** Lado a lado; `emGrelha` espalha-os por toda a largura e, no telemóvel, por três colunas. */
export function LinhaKpi({ kpis, emGrelha }: { kpis: Kpi[]; emGrelha?: boolean }) {
    return (
        <dl className={emGrelha ? `${e.kpis} ${e.grelha}` : e.kpis} data-teste="kpis">
            {kpis.map(({ rotulo, valor, tom }) => (
                <div key={rotulo}><dt>{rotulo}</dt><dd className={tom ? e[tom] : undefined}>{valor}</dd></div>
            ))}
        </dl>
    );
}
