import { useState } from 'react';
import { Barra, LegendaBarras, ListaBarras } from '../../componentes/Barra';
import { EstadoPainel } from '../../componentes/EstadoPainel';
import { LinhaKpi } from '../../componentes/LinhaKpi';
import { DuasColunas, Painel } from '../../componentes/Painel';
import { TituloPagina } from '../../componentes/TituloPagina';
import type { PrevisaoAvaliada } from '../../dados/tipos';
import { useRecurso } from '../../dados/useRecurso';
import { GraficoLinha } from '../../graficos/GraficoLinha';
import { comSinal, dataCompleta, dataCurta, percentagem, TRACO } from '../../regras/formato';
import { calibracao, filtrarHistorico, kpisHistorico, resumo, SEM_FILTROS, type Faixa, type Resumo } from '../../regras/historico';
import { Filtros } from './Filtros';
import { TabelaJogos } from './TabelaJogos';

export default function Historico() {
    const historico = useRecurso<PrevisaoAvaliada[]>('analytics/track_record.json');
    return (
        <>
            <TituloPagina titulo="Histórico" texto="Cada previsão comparada com o resultado real, e o que renderam as apostas sugeridas." />
            {historico.estado === 'a-carregar' ? <EstadoPainel estado="a-carregar" mensagem="A carregar o histórico de previsões…" /> : null}
            {historico.estado === 'erro' ? (
                <EstadoPainel estado="erro" mensagem="Não foi possível carregar o histórico. Verifique a ligação e tente de novo." aoRepetir={historico.repetir} />
            ) : null}
            {historico.estado === 'pronto' ? <Conteudo previsoes={Array.isArray(historico.dados) ? historico.dados : []} /> : null}
        </>
    );
}

function Conteudo({ previsoes }: { previsoes: PrevisaoAvaliada[] }) {
    const [filtro, setFiltro] = useState(SEM_FILTROS);
    if (!previsoes.length) {
        return <EstadoPainel estado="vazio" mensagem="Ainda não há previsões avaliadas. O histórico enche-se com as comparações diárias." />;
    }
    const linhas = filtrarHistorico(previsoes, filtro);
    const totais = resumo(linhas);
    return (
        <>
            <Filtros previsoes={previsoes} filtro={filtro} aoMudar={setFiltro} />
            <LinhaKpi emGrelha kpis={kpisHistorico(totais)} />
            <DuasColunas>
                <Banca resumo={totais} />
                <Calibracao faixas={calibracao(linhas)} />
            </DuasColunas>
            {/* outro filtro, outra lista: volta às primeiras 50 linhas */}
            <TabelaJogos key={JSON.stringify(filtro)} linhas={linhas} />
        </>
    );
}

const lucro = (v: number) => comSinal(v, 2);

function Banca({ resumo: { curva } }: { resumo: Resumo }) {
    const valores = curva.map(([, v]) => Number((v * 100).toFixed(2)));
    const datas = curva.map(([data]) => dataCompleta(data));
    return (
        <Painel titulo="Banca acumulada" nota={curva.length ? 'Lucro somado de todas as apostas sugeridas, em % da banca.' : undefined}>
            {curva.length ? (
                <GraficoLinha altura="media" rotulos={curva.map(([data]) => dataCurta(data))} titulos={datas} series={[{ nome: 'Lucro acumulado', valores }]}
                    formato={lucro} formatoEixo={v => `${v}%`}
                    descricao={`Banca acumulada de ${datas[0]} a ${datas.at(-1)}: acaba em ${lucro(valores.at(-1)!)}, com o ponto mais baixo em ${lucro(Math.min(...valores))} e o mais alto em ${lucro(Math.max(...valores))}.`} />
            ) : (
                <EstadoPainel estado="vazio" mensagem="Ainda não há apostas com stake registadas neste filtro. O lucro passa a ser registado a partir das comparações diárias novas." />
            )}
        </Painel>
    );
}

function Calibracao({ faixas }: { faixas: Faixa[] }) {
    return (
        <Painel titulo="O modelo acerta tanto como diz?">
            <ListaBarras>
                {faixas.map(({ nome, n, previsto, real }) => (previsto === null || real === null
                    ? <Barra key={nome} rotulo={nome} valor={null} texto={TRACO} apoio="sem jogos" />
                    : <Barra key={nome} rotulo={nome} valor={real} marca={previsto} texto={percentagem(real, 0)}
                        apoio={`previa ${percentagem(previsto)}, em ${n} ${n === 1 ? 'jogo' : 'jogos'}`} />))}
            </ListaBarras>
            <LegendaBarras barra="Acerto real" marca="Confiança média prevista" />
        </Painel>
    );
}
