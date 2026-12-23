import e from './Campo.module.css';

interface Props {
    /** Percentagem do lado esquerdo: é onde fica a rede. */
    prob1: number;
    /** O lado mais claro é o de quem deve ganhar. */
    primeiroGanha: boolean;
    /** Percentagem que as odds implicam para o vencedor. Desenha a faixa riscada até à rede. */
    implicita?: number | null;
    tamanho: 'grande' | 'linha';
}

/** Onde cai, da esquerda para a direita, o limite que as odds implicam. */
export const limiteDasOdds = (implicita: number, primeiroGanha: boolean) => (primeiroGanha ? implicita : 100 - implicita);

/** Um campo de ténis visto de cima, com a rede na probabilidade do modelo. É só o desenho: os números vão no texto. */
export function Campo({ prob1, primeiroGanha, implicita = null, tamanho }: Props) {
    const limite = implicita === null ? null : limiteDasOdds(implicita, primeiroGanha);
    return (
        <span className={tamanho === 'linha' ? `${e.campo} ${e.linha}` : e.campo} aria-hidden="true">
            <span className={e.zona} style={primeiroGanha ? { left: 0, width: `${prob1}%` } : { left: `${prob1}%`, right: 0 }} />
            {limite === null ? null : <span className={e.faixa} style={{ left: `${Math.min(prob1, limite)}%`, width: `${Math.abs(prob1 - limite)}%` }} />}
            {tamanho === 'grande' ? <span className={e.marcacoes} /> : null}
            <span className={e.rede} style={{ left: `${prob1}%` }} />
        </span>
    );
}
