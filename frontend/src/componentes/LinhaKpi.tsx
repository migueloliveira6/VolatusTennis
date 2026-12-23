import e from './LinhaKpi.module.css';

export interface Kpi { rotulo: string; valor: string; tom?: 'ganho' | 'perda' }

export function LinhaKpi({ kpis }: { kpis: Kpi[] }) {
    return (
        <dl className={e.kpis} data-teste="kpis">
            {kpis.map(({ rotulo, valor, tom }) => (
                <div key={rotulo}><dt>{rotulo}</dt><dd className={tom ? e[tom] : undefined}>{valor}</dd></div>
            ))}
        </dl>
    );
}
