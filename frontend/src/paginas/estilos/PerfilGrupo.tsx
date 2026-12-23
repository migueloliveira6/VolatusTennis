import { sinal } from '../../regras/formato';
import e from './PerfilGrupo.module.css';

/** Barras para os dois lados da média, em desvios-padrão. */
export function PerfilGrupo({ linhas }: { linhas: { nome: string; valor: number }[] }) {
    const limite = Math.max(1, ...linhas.map(l => Math.abs(l.valor)));
    return (
        <ul className={e.perfil}>
            {linhas.map(({ nome, valor }) => (
                <li key={nome} data-teste="perfil">
                    <span>{nome}</span>
                    <span className={e.calha} aria-hidden="true">
                        <span className={valor < 0 ? e.abaixo : e.acima} style={{ width: `${(Math.abs(valor) / limite) * 50}%` }} />
                    </span>
                    <span className={e.valor}>{sinal(valor)}</span>
                </li>
            ))}
        </ul>
    );
}
