import { useEffect, useMemo, useRef, useState } from 'react';
import { Botao, LigacaoBotao } from '../../componentes/Botao';
import { EstadoPainel } from '../../componentes/EstadoPainel';
import { BarraFiltros, Escolha, Filtro, Filtros } from '../../componentes/Filtro';
import { LinhaKpi } from '../../componentes/LinhaKpi';
import { SimboloSuperficie } from '../../componentes/SimboloSuperficie';
import { TituloPagina } from '../../componentes/TituloPagina';
import { Vazio } from '../../componentes/Vazio';
import type { PrevisaoJson, StatusJson } from '../../dados/tipos';
import { useRecurso } from '../../dados/useRecurso';
import { TELEGRAM } from '../../ligacoes';
import { conteudoVisivel } from '../../pwa/abertura';
import { hojeIso } from '../../regras/formato';
import {
    cabecalhoDoDia, destaque, filtrar, grupos, kpisPrevisoes, lerJogos, mensagemSemJogos, TODOS, torneios,
    type FiltroPrevisoes, type JogoVista, type Ordem,
} from '../../regras/previsoes';
import { ComoTemAcertado } from './ComoTemAcertado';
import { Destaque } from './Destaque';
import { LinhaJogo } from './LinhaJogo';
import e from './Previsoes.module.css';

const SEM_FILTRO: FiltroPrevisoes = { torneio: TODOS, soValor: false, ordem: 'tourney' };
const ORDENS = [['tourney', 'Por torneio'], ['conf', 'Maior confiança'], ['value', 'Maior valor']] as const satisfies [Ordem, string][];
const POUCOS_JOGOS = 3;
const nJogos = (n: number) => `${n} ${n === 1 ? 'jogo' : 'jogos'}`;

export function Previsoes() {
    const previsoes = useRecurso<PrevisaoJson[]>('predicts/predictions.json');
    const status = useRecurso<StatusJson>('predicts/status.json');

    const pronto = previsoes.estado === 'erro' || (previsoes.estado === 'pronto' && status.estado !== 'a-carregar');
    useEffect(() => { if (pronto) conteudoVisivel(); }, [pronto]);

    if (previsoes.estado === 'erro') {
        return (
            <>
                <TituloPagina titulo="Previsões do dia" />
                <EstadoPainel estado="erro" mensagem="Não foi possível carregar as previsões." aoRepetir={previsoes.repetir} />
            </>
        );
    }
    if (previsoes.estado === 'a-carregar' || status.estado === 'a-carregar') {
        return (
            <>
                <TituloPagina titulo="Previsões do dia" />
                <EstadoPainel estado="a-carregar" mensagem="A carregar previsões…" />
            </>
        );
    }
    // o status.json é um extra: sem ele, as previsões aparecem na mesma
    // um dia novo começa sem filtros: os torneios são outros
    return <Dia key={status.dados?.date} lista={Array.isArray(previsoes.dados) ? previsoes.dados : []} status={status.dados ?? { status: 'ready' }} />;
}

function Dia({ lista, status }: { lista: PrevisaoJson[]; status: StatusJson }) {
    const jogos = useMemo(() => lerJogos(lista), [lista]);
    const vazio = status.status === 'no_matches' || jogos.length === 0;
    const { titulo, aviso } = cabecalhoDoDia(status, vazio, hojeIso());
    return vazio ? <SemJogos titulo={titulo} texto={mensagemSemJogos(status)} /> : <ComJogos jogos={jogos} titulo={titulo} aviso={aviso} />;
}

function SemJogos({ titulo, texto }: { titulo: string; texto: string }) {
    return (
        <>
            <TituloPagina titulo={titulo} texto={texto}>
                <LigacaoBotao principal href={TELEGRAM}>Receber aviso no Telegram</LigacaoBotao>
            </TituloPagina>
            <ComoTemAcertado />
        </>
    );
}

function ComJogos({ jogos, titulo, aviso }: { jogos: JogoVista[]; titulo: string; aviso: string | null }) {
    const [filtro, setFiltro] = useState(SEM_FILTRO);
    const barra = useRef<HTMLDivElement>(null);
    const lista = filtrar(jogos, filtro);
    const kpis = kpisPrevisoes(lista);
    const emDestaque = destaque(lista);

    const limpar = () => {
        setFiltro({ ...filtro, torneio: TODOS, soValor: false });
        // o botão "Limpar filtros" desaparece: o foco passa para o filtro "Todos"
        barra.current?.querySelectorAll('button')[1]?.focus();
    };

    return (
        <>
            <TituloPagina titulo={titulo} texto={aviso ?? 'Quem o modelo acha que ganha, e onde as odds compensam.'}>
                <LinhaKpi kpis={[
                    { rotulo: 'Jogos', valor: kpis.jogos },
                    { rotulo: 'Com valor', valor: kpis.comValor },
                    { rotulo: 'Confiança média', valor: kpis.confianca },
                    { rotulo: 'ROI médio', valor: kpis.roi },
                ]} />
            </TituloPagina>
            {emDestaque ? <Destaque jogo={emDestaque} unico={jogos.length === 1} /> : null}
            {jogos.length > 1 ? (
                <div ref={barra}>
                    <BarraFiltros>
                        <FiltrosDosJogos jogos={jogos} filtro={filtro} aoMudar={setFiltro} />
                        <Escolha rotulo="Ordenar" valor={filtro.ordem} opcoes={ORDENS} aoMudar={ordem => setFiltro({ ...filtro, ordem })} />
                    </BarraFiltros>
                    <p className="so-leitor" role="status">{nJogos(lista.length)} com este filtro</p>
                </div>
            ) : null}
            {emDestaque ? null : (
                <Vazio titulo="Nenhum jogo com este filtro" texto="Experimente outro torneio ou desligue o filtro “Só com valor”.">
                    <Botao principal onClick={limpar}>Limpar filtros</Botao>
                </Vazio>
            )}
            {grupos(lista, filtro.ordem).map(g => <Grupo key={g.torneio ?? ''} {...g} emDestaque={emDestaque} />)}
            {jogos.length <= POUCOS_JOGOS ? <ComoTemAcertado /> : null}
        </>
    );
}

function FiltrosDosJogos({ jogos, filtro, aoMudar }: { jogos: JogoVista[]; filtro: FiltroPrevisoes; aoMudar: (f: FiltroPrevisoes) => void }) {
    const nomes = torneios(jogos);
    return (
        <Filtros rotulo="Filtrar jogos">
            <Filtro nome="Só com valor" n={jogos.filter(j => j.valor > 0).length} ativo={filtro.soValor}
                aoClicar={() => aoMudar({ ...filtro, soValor: !filtro.soValor })} />
            {[{ id: TODOS, nome: 'Todos', n: jogos.length }, ...(nomes.length > 1 ? nomes.map(t => ({ id: t.nome, ...t })) : [])].map(t => (
                <Filtro key={t.id} nome={t.nome} n={t.n} ativo={filtro.torneio === t.id} aoClicar={() => aoMudar({ ...filtro, torneio: t.id })} />
            ))}
        </Filtros>
    );
}

function Grupo({ torneio, jogos, emDestaque }: { torneio: string | null; jogos: JogoVista[]; emDestaque: JogoVista | null }) {
    const resto = jogos.filter(j => j.id !== emDestaque?.id);
    if (!resto.length) return null;
    const { superficie } = jogos[0]!;
    return (
        <section className={e.grupo} data-teste="grupo" aria-label={torneio ?? 'Jogos'}>
            {torneio ? (
                <h2>
                    <SimboloSuperficie chave={superficie.chave} />{torneio}{' '}
                    <small>{superficie.nome} · {nJogos(jogos.length)}{resto.length < jogos.length ? ', 1 em destaque' : ''}</small>
                </h2>
            ) : null}
            {resto.map(j => <LinhaJogo key={j.id} jogo={j} comTorneio={!torneio} />)}
        </section>
    );
}
