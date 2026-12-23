import { useCallback, useEffect, useState } from 'react';
import { pedir } from './pedir';

export type Recurso<T> =
    | { estado: 'a-carregar' | 'erro'; dados?: undefined; repetir: () => void }
    | { estado: 'pronto'; dados: T; repetir: () => void };

type Resposta<T> = { tentativa: number } & ({ dados: T } | { erro: true });

/** Tempo que o GitHub Pages guarda os ficheiros: antes disso, pedir outra vez daria o mesmo. */
const VALIDADE = 10 * 60_000;

/**
 * Um JSON do site. Quando a pessoa volta à página ou a ligação volta, os dados com mais de 10 minutos são pedidos
 * outra vez, porque uma app instalada pode ficar dias aberta. Se falhar, ficam os que estavam.
 */
export function useRecurso<T>(ficheiro: string, { renovar = true } = {}): Recurso<T> {
    const [tentativa, setTentativa] = useState(0);
    const [resposta, setResposta] = useState<Resposta<T>>();
    const repetir = useCallback(() => setTentativa(t => t + 1), []);

    useEffect(() => {
        let ativo = true;
        pedir<T>(ficheiro).then(
            dados => { if (ativo) setResposta({ tentativa, dados }); },
            (erro: unknown) => {
                console.error(erro);
                if (ativo) setResposta({ tentativa, erro: true });
            },
        );
        return () => { ativo = false; };
    }, [ficheiro, tentativa]);

    useEffect(() => {
        if (!renovar) return;
        const aoVoltar = (evento: Event) => {
            if (document.visibilityState !== 'visible') return;
            pedir<T>(ficheiro, evento.type === 'online' ? 1_000 : VALIDADE).then(
                dados => setResposta(r => {
                    if (!r || ('dados' in r && r.dados === dados)) return r;
                    // sem novidades fica o mesmo objeto, para não refazer listas e gráficos
                    const iguais = 'dados' in r && JSON.stringify(r.dados) === JSON.stringify(dados);
                    return { tentativa: r.tentativa, dados: iguais ? r.dados : dados };
                }),
                () => undefined,
            );
        };
        document.addEventListener('visibilitychange', aoVoltar);
        window.addEventListener('focus', aoVoltar);
        window.addEventListener('online', aoVoltar);
        return () => {
            document.removeEventListener('visibilitychange', aoVoltar);
            window.removeEventListener('focus', aoVoltar);
            window.removeEventListener('online', aoVoltar);
        };
    }, [ficheiro, renovar]);

    if (resposta?.tentativa !== tentativa) return { estado: 'a-carregar', repetir };
    return 'erro' in resposta ? { estado: 'erro', repetir } : { estado: 'pronto', dados: resposta.dados, repetir };
}

/** Junta vários recursos num só estado: há erro se algum falhar, e só está pronto com todos. */
export function estadoDe(...recursos: Recurso<unknown>[]): { estado: Recurso<unknown>['estado']; repetir: () => void } {
    const estados = recursos.map(r => r.estado);
    const estado = estados.includes('erro') ? 'erro' : estados.includes('a-carregar') ? 'a-carregar' : 'pronto';
    return { estado, repetir: () => recursos.filter(r => r.estado === 'erro').forEach(r => r.repetir()) };
}
