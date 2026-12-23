import { useMemo, useState } from 'react';
import { EstadoPainel } from '../../componentes/EstadoPainel';
import { LinhaKpi } from '../../componentes/LinhaKpi';
import { DuasColunas, Painel, Seccao } from '../../componentes/Painel';
import { TituloPagina } from '../../componentes/TituloPagina';
import type { EstilosJson } from '../../dados/tipos';
import { useRecurso } from '../../dados/useRecurso';
import { GraficoPontos } from '../../graficos/GraficoPontos';
import { distribuicao, ficha, lerGrupos, nomesJogadores, nuvem, perfil } from '../../regras/estilos';
import { milhares, numero, percentagem, TRACO } from '../../regras/formato';
import e from './Estilos.module.css';
import { FichaJogador } from './FichaJogador';
import { ListaGrupos } from './ListaGrupos';
import { PerfilGrupo } from './PerfilGrupo';
import { PesquisaJogador } from './PesquisaJogador';

export default function Estilos() {
    const estilos = useRecurso<EstilosJson>('analytics/clustering_dashboard.json', { renovar: false });
    const { dados } = estilos;
    return (
        <>
            <TituloPagina titulo="Estilos de jogo" texto="Jogadores agrupados pela forma como jogam: serviço, resposta e resultados por superfície.">
                {dados ? (
                    <LinhaKpi kpis={[
                        { rotulo: 'Jogadores', valor: milhares(dados.unique_players) },
                        { rotulo: 'Temporadas', valor: String(dados.seasons) },
                        { rotulo: 'Grupos', valor: String(dados.cluster_count) },
                    ]} />
                ) : null}
            </TituloPagina>
            {estilos.estado === 'a-carregar' ? <EstadoPainel estado="a-carregar" mensagem="A carregar os estilos de jogo (cerca de 6 MB, pode demorar uns segundos)…" /> : null}
            {estilos.estado === 'erro' ? (
                <EstadoPainel estado="erro" mensagem="Não foi possível carregar os estilos de jogo. Verifique a ligação e tente de novo." aoRepetir={estilos.repetir} />
            ) : null}
            {dados ? <Conteudo dados={dados} /> : null}
        </>
    );
}

function Conteudo({ dados }: { dados: EstilosJson }) {
    const [jogador, setJogador] = useState<string | null>(null);
    // são milhares de registos: só se voltam a percorrer quando é preciso
    const nomes = useMemo(() => nomesJogadores(dados), [dados]);
    const grupos = useMemo(() => lerGrupos(dados), [dados]);
    const pontos = useMemo(() => nuvem(dados, jogador), [dados, jogador]);
    const escolhido = jogador ? ficha(dados, jogador) : null;
    const { titulo, linhas } = perfil(dados, jogador);
    return (
        <>
            <PesquisaJogador nomes={nomes} escolhido={jogador} aoEscolher={setJogador} />
            {escolhido ? <FichaJogador ficha={escolhido} /> : <Distribuicao dados={dados} />}
            <DuasColunas>
                <Painel titulo="Mapa dos jogadores" nota="Cada ponto é uma época de um jogador. Pontos próximos jogam de forma parecida.">
                    <GraficoPontos {...pontos}
                        descricao={`Mapa com ${milhares(dados.scatter_points.length)} épocas de ${milhares(dados.unique_players)} jogadores${jogador ? `; em destaque, as ${pontos.destacados.length} de ${jogador}` : ''}.`} />
                </Painel>
                <Painel titulo={titulo} nota="A linha do meio é a média do circuito."><PerfilGrupo linhas={linhas} /></Painel>
            </DuasColunas>
            <ListaGrupos grupos={grupos} jogador={escolhido} />
            <Tecnico dados={dados} />
        </>
    );
}

function Distribuicao({ dados }: { dados: EstilosJson }) {
    return (
        <Seccao titulo="Que estilos há no circuito">
            <ul className={e.tira}>
                {distribuicao(dados).map(({ nome, epocas, parte }) => (
                    <li key={nome} style={{ flex: parte }}>
                        <b>{percentagem(parte)}</b> <span>{nome}</span> <small>{milhares(epocas)} épocas</small>
                    </li>
                ))}
            </ul>
        </Seccao>
    );
}

function Tecnico({ dados }: { dados: EstilosJson }) {
    const { best_method: metodo, best_metrics: metricas, largest_cluster: maior } = dados;
    const linhas = [
        ['Método', `${(metodo || TRACO).toUpperCase()}, ${dados.best_parameters?.n_clusters ?? dados.cluster_count} grupos`],
        ['Qualidade (silhouette)', metricas?.silhouette == null ? TRACO : numero(Number(metricas.silhouette), 3)],
        ['Maior grupo', maior?.size == null ? TRACO : `${milhares(maior.size)} épocas (${percentagem(maior.share_pct)})`],
        ['Registos', `${milhares(dados.source_rows)} épocas de jogador`],
    ];
    return (
        <details className={e.tecnico}>
            <summary>Detalhes técnicos</summary>
            <dl>{linhas.map(([nome, valor]) => <div key={nome}><dt>{nome}</dt><dd>{valor}</dd></div>)}</dl>
        </details>
    );
}
