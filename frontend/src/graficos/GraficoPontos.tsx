import type { ChartOptions } from 'chart.js';
import { Scatter } from 'react-chartjs-2';
import { cor } from '../tokens';
import e from './GraficoPontos.module.css';
import './registo';
import { opcoesBase } from './tema';

export interface PontoDoMapa { x: number; y: number; titulo: string; texto: string }
interface Props { todos: PontoDoMapa[]; destacados: PontoDoMapa[]; descricao: string }

const base = opcoesBase();
const eixoSemNumeros = { ticks: { display: false }, grid: { color: cor.linhaSuave }, border: { display: false } };
const options: ChartOptions<'scatter'> = {
    ...base,
    // são 15 mil pontos: os dados já vêm no formato que o Chart.js usa
    parsing: false,
    normalized: true,
    scales: { x: eixoSemNumeros, y: eixoSemNumeros },
    plugins: {
        tooltip: {
            ...base.plugins.tooltip,
            displayColors: false,
            // pontos sobrepostos: basta o de cima
            filter: (_, i) => i === 0,
            callbacks: {
                title: ([item]) => (item?.raw as PontoDoMapa | undefined)?.titulo ?? '',
                label: item => (item.raw as PontoDoMapa).texto,
            },
        },
    },
};

/** Nuvem de pontos. Os destacados ficam por cima e maiores, e os outros esbatem-se. */
export function GraficoPontos({ todos, destacados, descricao }: Props) {
    const datasets = [
        // o Chart.js desenha a primeira série por cima
        { data: destacados, backgroundColor: cor.acento, borderColor: cor.painel, borderWidth: 2, pointRadius: 8, pointHoverRadius: 9 },
        { data: todos, backgroundColor: destacados.length ? cor.pontoEsbatido : cor.ponto, borderWidth: 0, pointRadius: 2.5, pointHoverRadius: 6 },
    ];
    return <div className={e.caixa}><Scatter data={{ datasets }} options={options} role="img" aria-label={descricao} /></div>;
}
