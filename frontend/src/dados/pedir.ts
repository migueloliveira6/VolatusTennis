const pedidos = new Map<string, Promise<unknown>>();

/** Lê um JSON do site. Junta pedidos iguais e guarda os que correram bem; uma falha é esquecida. */
export function pedir<T>(ficheiro: string): Promise<T> {
    let pedido = pedidos.get(ficheiro);
    if (!pedido) {
        pedido = fetch(`/${ficheiro}`).then(resposta => {
            // um 404 do GitHub Pages devolve HTML, não JSON
            if (!resposta.ok) throw new Error(`${ficheiro}: HTTP ${resposta.status}`);
            return resposta.json();
        });
        pedidos.set(ficheiro, pedido);
        pedido.catch(() => pedidos.delete(ficheiro));
    }
    return pedido as Promise<T>;
}
