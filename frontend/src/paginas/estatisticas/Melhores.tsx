import { useState } from 'react';
import { EstadoPainel } from '../../componentes/EstadoPainel';
import { DuasColunas, Painel, Seccao } from '../../componentes/Painel';
import { SimboloSuperficie } from '../../componentes/SimboloSuperficie';
import { teclasDeSeparador } from '../../componentes/teclasDeSeparador';
import type { EloJson, Piso, Top10Json } from '../../dados/tipos';
import { estadoDe, useRecurso } from '../../dados/useRecurso';
import { GraficoLinha } from '../../graficos/GraficoLinha';
import { manterUltimo, seriesElo, top10 } from '../../regras/estatisticas';
import { dataCompleta, dataLonga, superficie } from '../../regras/formato';
import { series as cores } from '../../tokens';
import e from './Melhores.module.css';

const PISOS: Piso[] = ['hard', 'clay', 'grass'];
const CORES: Record<Piso, string> = { hard: 'var(--cor-piso-rapido)', clay: 'var(--cor-terra)', grass: 'var(--cor-relva)' };

export function Melhores() {
    const top = useRecurso<Top10Json>('data/top10_by_surface.json');
    const elo = useRecurso<EloJson>('data/elo_trends.json');
    const { estado, repetir } = estadoDe(top, elo);
    return (
        <Seccao titulo="Os melhores do circuito">
            {estado === 'a-carregar' ? <EstadoPainel estado="a-carregar" mensagem="A carregar o Top 10 e a evolução do ELO…" /> : null}
            {estado === 'erro' ? <EstadoPainel estado="erro" mensagem="Não foi possível carregar o Top 10 e a evolução do ELO." aoRepetir={repetir} /> : null}
            {top.dados && elo.dados ? <DuasColunas invertida><Top10 dados={top.dados} /><EvolucaoElo dados={elo.dados} /></DuasColunas> : null}
        </Seccao>
    );
}

function Top10({ dados }: { dados: Top10Json }) {
    const [piso, setPiso] = useState<Piso>('hard');
    const jogadores = top10(dados, piso);
    return (
        <Painel titulo="Top 10 por ELO">
            <div className={e.pisos} role="tablist" aria-label="Superfície">
                {PISOS.map((p, i) => {
                    const { chave, nome } = superficie(p);
                    return (
                        <button key={p} type="button" role="tab" id={`piso-${p}`} aria-controls="top10" aria-selected={p === piso} tabIndex={p === piso ? 0 : -1}
                            className={e.piso} onClick={() => setPiso(p)} onKeyDown={teclasDeSeparador(i, PISOS.length, novo => setPiso(PISOS[novo]!))}>
                            <SimboloSuperficie chave={chave} />{nome}
                        </button>
                    );
                })}
            </div>
            <div id="top10" role="tabpanel" aria-labelledby={`piso-${piso}`}>
                {jogadores.length ? (
                    <ol className={e.lista}>
                        {jogadores.map(j => (
                            <li key={j.nome}>
                                <span>{j.nome}</span> <b>{j.elo}</b>
                                <span className={e.barra} aria-hidden="true"><span style={{ width: `${j.largura}%`, background: CORES[piso] }} /></span>
                            </li>
                        ))}
                    </ol>
                ) : <EstadoPainel estado="vazio" mensagem="Sem dados disponíveis para esta superfície." />}
            </div>
        </Painel>
    );
}

function EvolucaoElo({ dados }: { dados: EloJson }) {
    const { datas, series, ultimaData } = seriesElo(dados);
    if (!datas.length) return <Painel titulo="Evolução do ELO dos 5 melhores"><EstadoPainel estado="vazio" mensagem="Ainda sem dados da evolução do ELO." /></Painel>;
    const linhas = series.map((s, i) => ({ nome: s.nome, cor: cores[i % cores.length], valores: manterUltimo(s.valores) }));
    const quando = `${dataLonga(ultimaData)} de ${ultimaData.slice(0, 4)}`;
    return (
        <Painel titulo="Evolução do ELO dos 5 melhores" nota={`ELO geral, com todos os pisos. Dados até ${quando}.`}>
            <GraficoLinha altura="alta" nomesNaPonta datas={datas} rotulos={datas.map(dataCompleta)} series={linhas} formato={v => v.toFixed(0)}
                descricao={`Evolução do ELO até ${quando}. No fim: ${linhas.map(l => `${l.nome} ${l.valores.at(-1)?.toFixed(0)}`).join(', ')}.`} />
        </Painel>
    );
}
