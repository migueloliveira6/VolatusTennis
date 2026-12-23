// Abertura: o logótipo fica no centro enquanto a página e as previsões carregam. O HTML e o CSS estão no index.html.
const MINIMO = 700;
/** Se os dados nunca chegarem, não prende o site para sempre. */
const MAXIMO = 8_000;
const ANIMACAO = 900;

const esperar = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

let marcar: () => void;
const conteudoPronto = new Promise<void>(resolve => { marcar = resolve; });
/** Há alguma coisa para mostrar: previsões, erro ou outro separador. */
export const conteudoVisivel = () => marcar();

export async function fecharAbertura(): Promise<void> {
    const paginaCarregada = document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise(resolve => { window.addEventListener('load', resolve, { once: true }); });
    await Promise.all([Promise.race([Promise.all([paginaCarregada, conteudoPronto]), esperar(MAXIMO)]), esperar(MINIMO)]);

    const abertura = document.getElementById('abertura');
    if (!abertura) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        abertura.classList.add('a-sair');
        await esperar(ANIMACAO);
    }
    abertura.remove();
}
