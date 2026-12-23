// Única fonte de cores, letra e espaços. O CSS recebe-os como variáveis (vite/tokens.ts)
// e os gráficos importam-nos diretamente.

export const cor = {
    fundo: '#141204',
    painel: '#1d1b0c',
    elevado: '#262a10',
    zona: '#54442b',
    linha: '#7a6850',
    linhaSuave: '#3a351d',
    texto: '#f4ecdd',
    secundario: '#bfb294',
    apagado: '#d3c7ab',
    acento: '#e8985e',
    tinta: '#141204',
    ganho: '#86d68f',
    perda: '#ff7d93',
    pisoRapido: '#5f9be0',
    terra: '#b8432c',
    relva: '#4f9d55',
    /** Riscas entre o limite do modelo e o das odds. */
    faixa: 'rgb(232 152 94 / .34)',
    /** Área por baixo de uma linha de gráfico. */
    area: 'rgb(232 152 94 / .14)',
    /** Por trás de um diálogo. */
    veu: 'rgb(8 7 2 / .72)',
    /** Pontos do mapa de jogadores, e os que ficam para trás quando há um escolhido. */
    ponto: 'rgb(232 152 94 / .38)',
    pontoEsbatido: 'rgb(191 178 148 / .28)',
    /** Linhas do campo. */
    marcacao: 'rgb(244 236 221 / .2)',
} as const;

/** Séries dos gráficos, sempre por esta ordem. */
export const series = ['#d9793b', '#3f86dd', '#b8960f', '#9a6be0', '#18a07f'] as const;

export const letra = {
    texto: "'Sofia Sans', system-ui, sans-serif",
    titulo: "'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif",
    marca: "'Sakana', sans-serif",
} as const;

export const tamanho = {
    minimo: '12.5px',
    apoio: '14px',
    texto: '16px',
    nome: '17px',
    marca: '19px',
    painel: '24px',
    seccao: '28px',
    numero: '30px',
    kpi: '34px',
    aposta: '46px',
    titulo: 'clamp(38px, 5vw, 56px)',
    nomeDestaque: 'clamp(30px, 4vw, 52px)',
    nomeDestaqueCurto: 'clamp(30px, 3.1vw, 44px)',
    destaque: 'clamp(72px, 10.5vw, 144px)',
    destaqueCurto: 'clamp(70px, 7.4vw, 104px)',
} as const;

export const espaco = {
    4: '4px', 8: '8px', 12: '12px', 16: '16px', 24: '24px', 32: '32px', 40: '40px', 56: '56px',
} as const;

export const altura = { barraInferior: '62px', campo: '60px', campoLargo: '96px' } as const;

export const canto = { barra: '4px', controlo: '6px', painel: '10px' } as const;

/** Larguras de ecrã, em px. O CSS não aceita variáveis em @media: os testes confirmam que usa estas. */
export const quebra = { medio: 1100, telemovel: 860, pequeno: 380 } as const;

const hifenes = (nome: string) => nome.replace(/[A-Z]/g, letraMaiuscula => `-${letraMaiuscula.toLowerCase()}`);

export function cssDosTokens(): string {
    const grupos = { cor, letra, tamanho, espaco, altura, canto, serie: Object.fromEntries(series.map((s, i) => [i + 1, s])) };
    const linhas = Object.entries(grupos).flatMap(([grupo, valores]) =>
        Object.entries(valores).map(([nome, valor]) => `--${grupo}-${hifenes(nome)}:${valor}`));
    return `:root{${linhas.join(';')}}`;
}
