import type { Ficha } from '../../regras/estilos';
import { enumerar } from '../../regras/formato';
import e from './Estilos.module.css';

export function FichaJogador({ ficha: { nome, estilo, vitorias, superficie, temporadas, grupos } }: { ficha: Ficha }) {
    const onde = grupos.length ? `, ${grupos.length > 1 ? 'nos grupos' : 'no grupo'} ${enumerar(grupos)}` : '';
    const factos = [['Estilo', estilo], ['Vitórias', vitorias], ['Superfície favorita', superficie], ['Temporadas', `${temporadas}${onde}`]];
    return (
        <section className={e.ficha} aria-label={`Ficha de ${nome}`}>
            <h2>{nome}</h2>
            <dl>{factos.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
        </section>
    );
}
