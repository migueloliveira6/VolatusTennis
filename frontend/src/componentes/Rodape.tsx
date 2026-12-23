import { BETEXPLORER, TENNISMYLIFE } from '../ligacoes';

export function Rodape({ className }: { className?: string }) {
    return (
        <footer className={className}>
            Informação estatística, não é aconselhamento de apostas. O stake sugerido é uma fração da banca (Kelly fracionado).<br />
            Dados históricos: <a href={TENNISMYLIFE} target="_blank" rel="noopener">TennisMyLife</a> (uso não comercial).
            {' '}Jogos e odds: <a href={BETEXPLORER} target="_blank" rel="noopener">BetExplorer</a>.
        </footer>
    );
}
