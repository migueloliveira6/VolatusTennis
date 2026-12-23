import type { Chart, ChartOptions, Plugin, PointElement } from 'chart.js';
import { useEffect, useRef } from 'react';
import { Line } from 'react-chartjs-2';
import { cor } from '../tokens';
import e from './GraficoLinha.module.css';
import './registo';
import { eixo, fonte, opcoesBase } from './tema';

export interface Serie {
    nome: string;
    valores: (number | null)[];
    cor?: string;
    /** Pontos a desenhar vazios, por terem poucos dados. */
    pontosVazios?: boolean[];
}

interface Props {
    rotulos: string[];
    series: Serie[];
    /** Datas dos pontos (AAAA-MM-DD). Com elas, o eixo é o tempo e as marcas são os anos. */
    datas?: string[];
    /** Texto de um valor, na dica e, sem `formatoEixo`, também no eixo. */
    formato: (valor: number, indice: number) => string;
    formatoEixo?: (valor: number) => string;
    /** Título da dica; por omissão, o rótulo do eixo. */
    titulos?: string[];
    /** O que o gráfico mostra, para quem não o vê. */
    descricao: string;
    /** Escreve o nome no fim de cada linha, para a cor nunca ser a única pista. */
    nomesNaPonta?: boolean;
    min?: number;
    max?: number;
    altura?: 'normal' | 'media' | 'alta';
}

type Ponto = number | null | { x: number; y: number };

const MARCAS = 9;

/** Eixo proporcional ao tempo, com o ano escrito no dia 1 de janeiro. */
function eixoDosAnos(datas: string[]) {
    const [primeira, ultima] = [datas[0]!, datas.at(-1)!];
    const [de, ate] = [Number(primeira.slice(0, 4)) + 1, Number(ultima.slice(0, 4))];
    const passo = Math.max(1, Math.ceil((ate - de + 1) / MARCAS));
    const anos = Array.from({ length: Math.max(0, Math.floor((ate - de) / passo) + 1) }, (_, i) => ate - i * passo).reverse();
    return {
        ...eixo,
        type: 'linear' as const,
        min: Date.parse(primeira),
        max: Date.parse(ultima),
        grid: { display: false },
        ticks: { ...eixo.ticks, callback: (v: string | number) => String(new Date(Number(v)).getUTCFullYear()) },
        afterBuildTicks: (escala: { ticks: { value: number }[] }) => { escala.ticks = anos.map(ano => ({ value: Date.UTC(ano, 0, 1) })); },
    };
}

const ENTRELINHA = 18;
const ESPACO_NOMES = 100;

const nomesNoFim: Plugin<'line'> = {
    id: 'nomesNoFim',
    afterDatasetsDraw(grafico) {
        const { ctx, chartArea, data } = grafico;
        const nomes = data.datasets.flatMap((serie, i) => {
            const ultimo = grafico.getDatasetMeta(i).data.filter(p => !(p as PointElement).skip).at(-1);
            return ultimo ? [{ texto: serie.label!.split(' ').at(-1)!, y: ultimo.y, cor: serie.borderColor as string }] : [];
        }).sort((a, b) => a.y - b.y);
        // afasta os que ficariam em cima uns dos outros, sem sair por baixo
        nomes.forEach((n, i) => { if (i) n.y = Math.max(n.y, nomes[i - 1]!.y + ENTRELINHA); });
        for (let i = nomes.length - 1, limite = chartArea.bottom; i >= 0; i--, limite -= ENTRELINHA) nomes[i]!.y = Math.min(nomes[i]!.y, limite);
        ctx.save();
        ctx.font = `600 ${fonte.size}px ${fonte.family}`;
        ctx.textBaseline = 'middle';
        for (const n of nomes) {
            ctx.fillStyle = n.cor;
            ctx.fillRect(chartArea.right + 6, n.y - 1.5, 8, 3);
            ctx.fillStyle = cor.texto;
            ctx.fillText(n.texto, chartArea.right + 18, n.y);
        }
        ctx.restore();
    },
};

/** Linha vertical na data apontada, para se ler o valor de todas as séries nesse dia. */
const guia: Plugin<'line'> = {
    id: 'guia',
    beforeDatasetsDraw({ ctx, chartArea, tooltip }) {
        if (!tooltip?.getActiveElements().length) return;
        ctx.save();
        ctx.fillStyle = cor.linha;
        ctx.fillRect(tooltip.caretX - 0.5, chartArea.top, 1, chartArea.height);
        ctx.restore();
    },
};

export function GraficoLinha(props: Props) {
    const { rotulos, series, datas, formato, formatoEixo = v => formato(v, 0), titulos = rotulos, descricao, nomesNaPonta = false, min, max, altura = 'normal' } = props;
    const grafico = useRef<Chart<'line', Ponto[]>>(null);
    // o canvas não se redesenha sozinho quando a letra acaba de carregar
    useEffect(() => { document.fonts.ready.then(() => grafico.current?.update()); }, []);

    const unica = series.length === 1;
    const base = opcoesBase();
    const options: ChartOptions<'line'> = {
        ...base,
        layout: { padding: { right: nomesNaPonta ? ESPACO_NOMES : 0, top: 6 } },
        interaction: { mode: 'index', intersect: false },
        scales: {
            x: datas ? eixoDosAnos(datas) : { ...eixo, grid: { display: false }, ticks: { ...eixo.ticks, maxTicksLimit: 12 } },
            y: { ...eixo, min, max, border: { display: false }, grid: { color: cor.linhaSuave }, ticks: { ...eixo.ticks, maxTicksLimit: 6, callback: v => formatoEixo(Number(v)) } },
        },
        plugins: {
            tooltip: {
                ...base.plugins.tooltip,
                displayColors: !unica,
                itemSort: (a, b) => (b.parsed.y ?? 0) - (a.parsed.y ?? 0),
                callbacks: {
                    title: ([item]) => (item ? titulos[item.dataIndex] : ''),
                    label: ({ parsed: { y }, dataIndex, dataset }) => (y === null ? '' : unica ? formato(y, dataIndex) : `${dataset.label}: ${formato(y, dataIndex)}`),
                },
            },
        },
    };
    const datasets = series.map(s => {
        const c = s.cor ?? cor.acento;
        return {
            label: s.nome,
            data: datas ? s.valores.map((y, i): Ponto => ({ x: Date.parse(datas[i]!), y: y ?? NaN })) : s.valores,
            borderColor: c,
            borderWidth: 2,
            backgroundColor: cor.area,
            fill: unica,
            clip: 8,
            spanGaps: true,
            pointRadius: unica ? 3.5 : 0,
            pointHoverRadius: 5,
            pointBorderColor: c,
            pointBackgroundColor: s.valores.map((_, i) => (s.pontosVazios?.[i] ? cor.painel : c)),
        };
    });
    return (
        <div className={altura === 'normal' ? e.caixa : `${e.caixa} ${e[altura]}`}>
            <Line ref={grafico} data={{ labels: rotulos, datasets }} options={options} role="img" aria-label={descricao}
                plugins={nomesNaPonta ? [guia, nomesNoFim] : [guia]} />
        </div>
    );
}
