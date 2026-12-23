import type { JogoVista } from '../../regras/previsoes';
import e from './Factos.module.css';

/** ELO, confrontos, ROI e a explicação. O stake só entra na lista: no destaque já está ao lado. */
export function Factos({ jogo, comStake }: { jogo: JogoVista; comStake: boolean }) {
    return (
        <>
            <dl className={comStake ? `${e.factos} ${e.quatro}` : e.factos}>
                <div><dt>Diferença de ELO</dt><dd>{jogo.elo}</dd></div>
                <div><dt>Confrontos diretos</dt><dd>{jogo.confrontos}</dd></div>
                {comStake ? <div><dt>Stake sugerido</dt><dd>{jogo.valor > 0 ? `${jogo.stakeTexto} da banca` : 'Sem valor'}</dd></div> : null}
                <div><dt>ROI esperado</dt><dd className={jogo.roi > 0 ? e.ganho : jogo.roi < 0 ? e.perda : undefined}>{jogo.roiTexto}</dd></div>
            </dl>
            {jogo.nota ? <p className={e.nota} data-teste="nota">{jogo.nota}</p> : null}
        </>
    );
}
