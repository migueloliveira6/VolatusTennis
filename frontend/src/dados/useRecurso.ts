import { useCallback, useEffect, useState } from 'react';
import { pedir } from './pedir';

export type Recurso<T> =
    | { estado: 'a-carregar' | 'erro'; dados?: undefined; repetir: () => void }
    | { estado: 'pronto'; dados: T; repetir: () => void };

type Resposta<T> = { tentativa: number } & ({ dados: T } | { erro: true });

export function useRecurso<T>(ficheiro: string): Recurso<T> {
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

    if (resposta?.tentativa !== tentativa) return { estado: 'a-carregar', repetir };
    return 'erro' in resposta ? { estado: 'erro', repetir } : { estado: 'pronto', dados: resposta.dados, repetir };
}

/** Junta vários recursos num só estado: há erro se algum falhar, e só está pronto com todos. */
export function estadoDe(...recursos: Recurso<unknown>[]): { estado: Recurso<unknown>['estado']; repetir: () => void } {
    const estados = recursos.map(r => r.estado);
    const estado = estados.includes('erro') ? 'erro' : estados.includes('a-carregar') ? 'a-carregar' : 'pronto';
    return { estado, repetir: () => recursos.filter(r => r.estado === 'erro').forEach(r => r.repetir()) };
}
