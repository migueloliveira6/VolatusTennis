import { Barra, ListaBarras } from '../../componentes/Barra';
import { Campo } from '../../componentes/Campo';
import { EstadoPainel } from '../../componentes/EstadoPainel';
import { DuasColunas, Painel } from '../../componentes/Painel';
import { TituloPagina } from '../../componentes/TituloPagina';
import type { DiaJson, FaixaJson, GlobalJson } from '../../dados/tipos';
import { estadoDe, useRecurso } from '../../dados/useRecurso';
import { GraficoLinha } from '../../graficos/GraficoLinha';
import { nomesDosMeses, porFaixa, porMes } from '../../regras/estatisticas';
import { milhares, percentagem } from '../../regras/formato';
import e from './Estatisticas.module.css';
import { Melhores } from './Melhores';

export default function Estatisticas() {
    const total = useRecurso<GlobalJson>('analytics/global_stats.json');
    const dias = useRecurso<DiaJson[]>('analytics/accuracy_by_date.json');
    const faixas = useRecurso<FaixaJson[]>('analytics/accuracy_by_confidence.json');
    const { estado, repetir } = estadoDe(total, dias, faixas);
    return (
        <>
            <TituloPagina titulo="Estatísticas" texto="Como o modelo se tem portado ao longo do tempo." />
            {estado === 'a-carregar' ? <EstadoPainel estado="a-carregar" mensagem="A carregar estatísticas…" /> : null}
            {estado === 'erro' ? (
                <EstadoPainel estado="erro" mensagem="Não foi possível carregar as estatísticas. Verifique a ligação e tente de novo." aoRepetir={repetir} />
            ) : null}
            {total.dados && dias.dados && faixas.dados ? (
                <>
                    <Acerto {...total.dados} />
                    <DuasColunas>
                        <AcertoPorMes dias={dias.dados} />
                        <AcertoPorConfianca faixas={faixas.dados} />
                    </DuasColunas>
                    {/* só aqui se pedem os ficheiros do ELO, para não atrasarem o resto */}
                    <Melhores />
                </>
            ) : null}
        </>
    );
}

function Acerto({ accuracy, correct, wrong, total_predictions }: GlobalJson) {
    return (
        <div className={e.arena} data-teste="acerto">
            <Campo tamanho="grande" prob1={accuracy} primeiroGanha />
            <p className={e.lado}><b>{percentagem(accuracy, 2)}</b> <span>de acerto: {milhares(correct)} previsões certas</span></p>
            <p className={e.lado}><b>{milhares(wrong)}</b> <span>erradas, em {milhares(total_predictions)}</span></p>
        </div>
    );
}

/** Com menos previsões do que isto, a taxa de um mês diz pouco. */
const POUCAS = 20;

function AcertoPorMes({ dias }: { dias: DiaJson[] }) {
    const meses = porMes(dias);
    if (!meses.length) return <Painel titulo="Acerto por mês"><EstadoPainel estado="vazio" mensagem="Ainda sem dados de evolução por data." /></Painel>;
    const nomes = nomesDosMeses(meses.map(m => m.mes));
    const fracos = meses.flatMap((m, i) => (m.n < POUCAS ? [`${nomes[i]}: ${m.n}`] : []));
    return (
        <Painel titulo="Acerto por mês" nota={fracos.length ? `Ponto vazio: menos de ${POUCAS} previsões nesse mês (${fracos.join(', ')}).` : undefined}>
            <GraficoLinha min={0} max={100} rotulos={nomes}
                series={[{ nome: 'Taxa de acerto', valores: meses.map(m => m.taxa), pontosVazios: meses.map(m => m.n < POUCAS) }]}
                formato={(taxa, i) => `${percentagem(taxa)} em ${milhares(meses[i]!.n)} previsões`} formatoEixo={v => `${v}%`}
                descricao={`Acerto por mês: ${meses.map((m, i) => `${nomes[i]} ${percentagem(m.taxa)}`).join('; ')}.`} />
        </Painel>
    );
}

function AcertoPorConfianca({ faixas }: { faixas: FaixaJson[] }) {
    return (
        <Painel titulo="Acerto por confiança do modelo">
            {faixas.length ? (
                <ListaBarras>
                    {porFaixa(faixas).map(f => (
                        <Barra key={f.nome} rotulo={f.nome} valor={f.taxa} texto={percentagem(f.taxa)} apoio={`${milhares(f.certas)} de ${milhares(f.total)} certas`} />
                    ))}
                </ListaBarras>
            ) : <EstadoPainel estado="vazio" mensagem="Ainda sem dados por faixa de confiança." />}
        </Painel>
    );
}
