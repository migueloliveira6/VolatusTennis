import { Escolha, Pesquisa, Visto } from '../../componentes/Filtro';
import type { PrevisaoAvaliada } from '../../dados/tipos';
import { superficie } from '../../regras/formato';
import { opcoes, TODOS, type FiltroHistorico } from '../../regras/historico';
import e from './Filtros.module.css';

const PERIODOS = [[TODOS, 'Tudo'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias']] as const;
const CONFIANCAS = [['0', 'Todas'], ['60', '60% ou mais'], ['70', '70% ou mais'], ['80', '80% ou mais']] as const;

interface Props { previsoes: PrevisaoAvaliada[]; filtro: FiltroHistorico; aoMudar: (f: FiltroHistorico) => void }

export function Filtros({ previsoes, filtro, aoMudar }: Props) {
    const mudar = (parte: Partial<FiltroHistorico>) => aoMudar({ ...filtro, ...parte });
    return (
        <div className={e.filtros} role="group" aria-label="Filtros do histórico">
            <Escolha emColuna rotulo="Período" valor={String(filtro.periodo)} opcoes={PERIODOS}
                aoMudar={v => mudar({ periodo: v === TODOS ? TODOS : Number(v) as 30 | 90 })} />
            <Escolha emColuna rotulo="Torneio" valor={filtro.torneio}
                opcoes={[[TODOS, 'Todos'], ...opcoes(previsoes, 'tourney').map(t => [t, t] as const)]} aoMudar={torneio => mudar({ torneio })} />
            <Escolha emColuna rotulo="Superfície" valor={filtro.superficie}
                opcoes={[[TODOS, 'Todas'], ...opcoes(previsoes, 'surface').map(s => [s, superficie(s).nome] as const)]} aoMudar={v => mudar({ superficie: v })} />
            <Escolha emColuna rotulo="Confiança" valor={String(filtro.confMin)} opcoes={CONFIANCAS}
                aoMudar={v => mudar({ confMin: Number(v) as FiltroHistorico['confMin'] })} />
            <Pesquisa rotulo="Jogador" valor={filtro.jogador} sugestao="Nome do jogador" aoMudar={jogador => mudar({ jogador })} />
            <Visto rotulo="Só apostas" ativo={filtro.soApostas} aoMudar={soApostas => mudar({ soApostas })} />
        </div>
    );
}
