// Regras do separador Previsões, iguais às do site anterior (docs/js/app.js).
import type { PrevisaoJson, StatusJson } from '../dados/tipos';
import { comSinal, dataLonga, numero, odd, percentagem, superficie, TRACO, type Superficie } from './formato';

export interface JogoVista {
    id: string;
    torneio: string;
    superficie: Superficie;
    p1: string;
    p2: string;
    vencedor: string;
    primeiroGanha: boolean;
    confianca: number;
    prob1: number;
    prob2: number;
    prob1Texto: string;
    prob2Texto: string;
    odd1: string;
    odd2: string;
    /** Probabilidade (%) que a odd do vencedor previsto implica. */
    implicita: number | null;
    /** Fração da banca a apostar; acima de zero, o jogo tem valor. */
    valor: number;
    roi: number;
    stakeTexto: string;
    roiTexto: string;
    elo: string;
    confrontos: string;
    nota: string;
}

export type Ordem = 'tourney' | 'conf' | 'value';
export const TODOS = 'all';
export interface FiltroPrevisoes { torneio: string; soValor: boolean; ordem: Ordem }

const apelido = (nome: string) => nome.trim().split(/\s+/).at(-1) ?? '';

function explicar(vencedor: string, confianca: number, oddVencedor: number, implicita: number | null, comValor: boolean): string {
    if (implicita === null) return '';
    const oddTexto = numero(oddVencedor, 2);
    if (comValor) {
        return implicita < confianca
            ? `O modelo dá ${percentagem(confianca)} a ${apelido(vencedor)}, mas as odds de ${oddTexto} implicam apenas ${percentagem(implicita, 0)}.`
            : '';
    }
    return implicita > confianca
        ? `Porquê sem valor? As odds de ${oddTexto} implicam ${percentagem(implicita, 0)} de probabilidade, acima dos ${percentagem(confianca)} do modelo.`
        : `Porquê sem valor? A vantagem do modelo sobre as odds (${numero(confianca - implicita)} p.p.) fica abaixo do mínimo para apostar.`;
}

function lerJogo(m: PrevisaoJson, indice: number): JogoVista {
    const p1 = m['Jogador 1'];
    const p2 = m['Jogador 2'];
    const vencedor = m['Vencedor Previsto'];
    const primeiroGanha = vencedor === p1;
    const confianca = Number(m['Confiança (%)']) || 0;
    const prob1 = primeiroGanha ? confianca : 100 - confianca;
    const prob2 = 100 - prob1;
    const valor = Number(m['Valor Aposta']) || 0;
    const roi = Number(m['ROI Esperado (%)']) || 0;
    const oddVencedor = Number(primeiroGanha ? m['Odd 1'] : m['Odd 2']);
    const implicita = oddVencedor > 0 ? 100 / oddVencedor : null;
    const elo = Number(m['ELO Diff']) || 0; // Jogador 1 - Jogador 2
    const confrontos = String(m.H2H ?? TRACO);
    return {
        id: String(indice),
        torneio: m.Torneio,
        superficie: superficie(m['Superfície']),
        p1, p2, vencedor, primeiroGanha, confianca, prob1, prob2,
        prob1Texto: percentagem(prob1),
        prob2Texto: percentagem(prob2),
        odd1: odd(m['Odd 1']),
        odd2: odd(m['Odd 2']),
        implicita, valor, roi,
        stakeTexto: percentagem(valor * 100),
        roiTexto: comSinal(roi),
        elo: elo === 0 ? 'Igual' : `${apelido(elo > 0 ? p1 : p2)} +${Math.round(Math.abs(elo))}`,
        confrontos: /sem confrontos/i.test(confrontos) ? 'Sem confrontos anteriores' : confrontos,
        nota: explicar(vencedor, confianca, oddVencedor, implicita, valor > 0),
    };
}

export const lerJogos = (lista: PrevisaoJson[]): JogoVista[] => lista.map(lerJogo);

export function filtrar(jogos: JogoVista[], { torneio, soValor }: FiltroPrevisoes): JogoVista[] {
    return jogos.filter(j => (torneio === TODOS || j.torneio === torneio) && (!soValor || j.valor > 0));
}

const media = (jogos: JogoVista[], campo: 'confianca' | 'roi') => jogos.reduce((soma, j) => soma + j[campo], 0) / jogos.length;

export function kpisPrevisoes(jogos: JogoVista[]) {
    // o ROI médio é só das apostas com valor: as outras têm ROI 0 e diluíam a média
    const comValor = jogos.filter(j => j.valor > 0);
    return {
        jogos: String(jogos.length),
        comValor: String(comValor.length),
        confianca: jogos.length ? percentagem(media(jogos, 'confianca')) : TRACO,
        roi: comValor.length ? comSinal(media(comValor, 'roi')) : TRACO,
    };
}

const porConfianca = (a: JogoVista, b: JogoVista) => b.confianca - a.confianca;
const porRoi = (a: JogoVista, b: JogoVista) => b.roi - a.roi || porConfianca(a, b);

/** O jogo com valor em que o modelo tem mais confiança; sem nenhum com valor, o de maior confiança. */
export function destaque(jogos: JogoVista[]): JogoVista | null {
    return [...jogos].sort((a, b) => Number(b.valor > 0) - Number(a.valor > 0) || porConfianca(a, b))[0] ?? null;
}

function porTorneio(jogos: JogoVista[]): [string, JogoVista[]][] {
    const mapa = new Map<string, JogoVista[]>();
    for (const j of jogos) mapa.set(j.torneio, [...(mapa.get(j.torneio) ?? []), j]);
    return [...mapa].sort(([a], [b]) => (a < b ? -1 : 1));
}

export function grupos(jogos: JogoVista[], ordem: Ordem): { torneio: string | null; jogos: JogoVista[] }[] {
    if (ordem === 'tourney') return porTorneio(jogos).map(([torneio, lista]) => ({ torneio, jogos: [...lista].sort(porConfianca) }));
    return [{ torneio: null, jogos: [...jogos].sort(ordem === 'value' ? porRoi : porConfianca) }];
}

export const torneios = (jogos: JogoVista[]) => porTorneio(jogos).map(([nome, lista]) => ({ nome, n: lista.length }));

export function cabecalhoDoDia({ status, date }: StatusJson, vazio: boolean, hoje: string): { titulo: string; aviso: string | null } {
    const data = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
    // o engine não conseguiu ler os jogos: não é o mesmo que não haver
    if (vazio && status === 'unavailable') return { titulo: `Ainda não temos os jogos de ${data && data !== hoje ? dataLonga(data) : 'hoje'}`, aviso: null };
    if (vazio) return { titulo: data && data !== hoje ? `Não há jogos a ${dataLonga(data)}` : 'Hoje não há jogos', aviso: null };
    return {
        titulo: data ? `Previsões de ${dataLonga(data)}` : 'Previsões do dia',
        // a pipeline pode estar parada: jogos antigos não se apresentam como de hoje
        aviso: data && data < hoje ? 'Ainda não há previsões mais recentes.' : null,
    };
}

export function mensagemSemJogos({ status, message }: StatusJson): string {
    if (status === 'unavailable') return message || 'Não foi possível obter os jogos. As previsões ficam disponíveis assim que a informação voltar.';
    return `${message || 'Não há jogos de ténis disponíveis para hoje.'} As previsões voltam assim que houver jogos.`;
}
