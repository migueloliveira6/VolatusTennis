const pedidos = new Map<string, { pedido: Promise<unknown>; em: number }>();

/**
 * Lê um JSON do site. Junta pedidos iguais e guarda os que correram bem; uma falha é esquecida.
 * Com `validade` (ms), o que for mais antigo pede-se outra vez; se esse pedido falhar, fica o que havia.
 */
export function pedir<T>(ficheiro: string, validade = Infinity): Promise<T> {
    const anterior = pedidos.get(ficheiro);
    if (anterior && Date.now() - anterior.em < validade) return anterior.pedido as Promise<T>;
    const novo = {
        em: Date.now(),
        pedido: fetch(`/${ficheiro}`).then(resposta => {
            // um 404 do GitHub Pages devolve HTML, não JSON
            if (!resposta.ok) throw new Error(`${ficheiro}: HTTP ${resposta.status}`);
            return resposta.json();
        }),
    };
    pedidos.set(ficheiro, novo);
    novo.pedido.catch(() => {
        if (pedidos.get(ficheiro) !== novo) return;
        if (anterior) pedidos.set(ficheiro, anterior);
        else pedidos.delete(ficheiro);
    });
    return novo.pedido as Promise<T>;
}
