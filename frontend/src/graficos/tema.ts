import type { ChartOptions } from 'chart.js';
import { cor, letra, tamanho } from '../tokens';

export const fonte = { family: letra.texto, size: parseFloat(tamanho.apoio) };

/** Aspeto comum a todos os gráficos, só com os tokens. */
export function opcoesBase() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        font: fonte,
        color: cor.secundario,
        plugins: {
            tooltip: {
                backgroundColor: cor.elevado,
                borderColor: cor.linha,
                borderWidth: 1,
                titleColor: cor.texto,
                bodyColor: cor.texto,
                titleFont: { ...fonte, weight: 'bold' },
                bodyFont: fonte,
                padding: 12,
                cornerRadius: 6,
                boxWidth: 10,
                boxHeight: 3,
                boxPadding: 6,
            },
        },
    } satisfies ChartOptions;
}

export const eixo = { ticks: { color: cor.secundario, font: fonte, maxRotation: 0 }, border: { color: cor.linha } };
