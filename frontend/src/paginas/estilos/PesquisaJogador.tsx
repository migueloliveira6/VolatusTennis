import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Botao } from '../../componentes/Botao';
import { procurar } from '../../regras/estilos';
import e from './PesquisaJogador.module.css';

const TODOS = 'Todos os jogadores';
interface Props { nomes: string[]; escolhido: string | null; aoEscolher: (jogador: string | null) => void }

/** Campo com sugestões, segundo o padrão WAI-ARIA Combobox. */
export function PesquisaJogador({ nomes, escolhido, aoEscolher }: Props) {
    const [texto, setTexto] = useState(escolhido ?? '');
    const [aberta, setAberta] = useState(false);
    const [ativa, setAtiva] = useState(-1);
    const campo = useRef<HTMLInputElement>(null);
    const opcaoAtiva = useRef<HTMLDivElement>(null);
    // null é "Todos os jogadores", sempre a primeira opção
    const opcoes: (string | null)[] = aberta ? [null, ...procurar(nomes, texto)] : [];

    useEffect(() => { opcaoAtiva.current?.scrollIntoView({ block: 'nearest' }); }, [ativa]);

    const abrir = () => { setAberta(true); setAtiva(-1); };
    const fechar = () => { setAberta(false); setAtiva(-1); };
    const escolher = (jogador: string | null) => {
        setTexto(jogador ?? '');
        fechar();
        aoEscolher(jogador);
    };
    const mover = (passo: number) => {
        const total = aberta ? opcoes.length : procurar(nomes, texto).length + 1;
        setAberta(true);
        setAtiva(i => (i < 0 ? (passo > 0 ? 0 : total - 1) : (i + passo + total) % total));
    };
    const aoTeclar = (evento: KeyboardEvent) => {
        if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') mover(evento.key === 'ArrowDown' ? 1 : -1);
        else if (evento.key === 'Escape' && aberta) fechar();
        else if (evento.key === 'Enter' && aberta) {
            // sem opção marcada, vale o primeiro nome encontrado
            const alvo = ativa >= 0 ? opcoes[ativa] : texto.trim() ? opcoes[1] : undefined;
            if (alvo === undefined) return;
            escolher(alvo);
        } else return;
        evento.preventDefault();
    };

    return (
        <div className={e.pesquisa}>
            <div className={e.campo}>
                <label htmlFor="jogador">Ver um jogador</label>
                <input ref={campo} id="jogador" type="text" role="combobox" autoComplete="off" spellCheck={false} placeholder="Pesquisar jogador…"
                    aria-autocomplete="list" aria-expanded={aberta} aria-controls="jogadores" aria-activedescendant={ativa >= 0 ? `jogador-${ativa}` : undefined}
                    value={texto} onChange={evento => { setTexto(evento.target.value); abrir(); }} onFocus={abrir} onBlur={fechar} onKeyDown={aoTeclar} />
                <div id="jogadores" role="listbox" aria-label="Jogadores" className={e.lista} hidden={!aberta}>
                    {opcoes.map((jogador, i) => (
                        <div key={jogador ?? ''} id={`jogador-${i}`} ref={i === ativa ? opcaoAtiva : undefined} role="option" aria-selected={i === ativa}
                            className={[e.opcao, jogador === null && e.todos, i === ativa && e.ativa].filter(Boolean).join(' ')}
                            // antes de o campo perder o foco, que fecha a lista
                            onMouseDown={evento => { evento.preventDefault(); escolher(jogador); }}>
                            {jogador ?? TODOS}
                        </div>
                    ))}
                </div>
                {aberta && opcoes.length === 1 ? <p className={e.semNomes} role="status">Nenhum jogador encontrado.</p> : null}
            </div>
            {texto.trim() ? <Botao onClick={() => { escolher(null); campo.current?.focus(); }}>Mostrar todos</Botao> : null}
        </div>
    );
}
