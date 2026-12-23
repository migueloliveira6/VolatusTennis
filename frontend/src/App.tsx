import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import e from './App.module.css';
import { Cabecalho } from './componentes/Cabecalho';
import { EstadoPainel } from './componentes/EstadoPainel';
import { Fronteira } from './componentes/Fronteira';
import { Rodape } from './componentes/Rodape';
import { Previsoes } from './paginas/previsoes/Previsoes';
import { conteudoVisivel } from './pwa/abertura';
import { Avisos } from './pwa/Avisos';
import { SEPARADORES, separadorDoHash, type Separador } from './separadores';

// As Previsões vêm com a página; o resto só quando é preciso
const carregar = {
    estatisticas: () => import('./paginas/estatisticas/Estatisticas'),
    historico: () => import('./paginas/historico/Historico'),
    clustering: () => import('./paginas/estilos/Estilos'),
};
const PAGINAS: Record<Separador, ComponentType> = {
    previsoes: Previsoes,
    estatisticas: lazy(carregar.estatisticas),
    historico: lazy(carregar.historico),
    clustering: lazy(carregar.clustering),
};
const adiantar = (separador: Separador) => {
    if (separador !== 'previsoes') carregar[separador]().catch(() => undefined);
};

export function App() {
    const [ativo, setAtivo] = useState<Separador>(() => separadorDoHash(location.hash) ?? 'previsoes');
    // um separador visitado fica montado, para manter os filtros
    const [visitados, setVisitados] = useState<ReadonlySet<Separador>>(() => new Set([ativo]));

    const abrir = (separador: Separador) => {
        setAtivo(separador);
        setVisitados(antes => (antes.has(separador) ? antes : new Set([...antes, separador])));
    };
    const escolher = (separador: Separador) => {
        abrir(separador);
        if (location.hash !== `#${separador}`) history.replaceState(null, '', `#${separador}`);
    };

    useEffect(() => {
        // as Previsões avisam quando têm os dados; os outros separadores mostram logo o seu estado
        if (ativo !== 'previsoes') conteudoVisivel();
    }, [ativo]);
    useEffect(() => {
        const seguirHash = () => {
            const separador = separadorDoHash(location.hash);
            if (separador) abrir(separador);
        };
        window.addEventListener('hashchange', seguirHash);
        return () => window.removeEventListener('hashchange', seguirHash);
    }, []);

    return (
        <>
            <Cabecalho ativo={ativo} aoEscolher={escolher} aoAproximar={adiantar} />
            <div className={e.conteudo}>
                <main id="conteudo">
                    {SEPARADORES.map(({ id }) => {
                        const Pagina = PAGINAS[id];
                        return (
                            <div key={id} id={`tab-${id}`} className={e.painel} role="tabpanel" aria-labelledby={`tabbtn-${id}`}
                                tabIndex={0} hidden={id !== ativo}>
                                {visitados.has(id) ? (
                                    <Fronteira>
                                        <Suspense fallback={<EstadoPainel estado="a-carregar" mensagem="A abrir…" />}><Pagina /></Suspense>
                                    </Fronteira>
                                ) : null}
                            </div>
                        );
                    })}
                </main>
                <Rodape className={e.rodape} />
            </div>
            <Avisos />
        </>
    );
}
