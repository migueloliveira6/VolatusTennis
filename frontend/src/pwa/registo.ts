const versaoDaPagina = () => document.querySelector<HTMLMetaElement>('meta[name=versao]')?.content;

function versaoDe(worker: ServiceWorker): Promise<string> {
    return new Promise(resolve => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = evento => resolve(String(evento.data));
        worker.postMessage('VERSAO', [port2]);
    });
}

/**
 * Regista o service worker. Quando há uma versão à espera:
 * - se a página já é dessa versão (abriu com rede), ativa-a em silêncio;
 * - se não, chama `aoHaverVersao` com a função que atualiza. Só recarrega quando a pessoa pede.
 */
export function registarServiceWorker(aoHaverVersao: (atualizar: () => void) => void): void {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let pedida = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (pedida) location.reload();
    });

    const avaliar = async (worker: ServiceWorker) => {
        const versao = await versaoDe(worker);
        if (versao === versaoDaPagina()) {
            worker.postMessage('SKIP_WAITING');
            return;
        }
        aoHaverVersao(() => {
            // outro separador pode já a ter ativado
            if (worker.state !== 'installed') return location.reload();
            pedida = true;
            worker.postMessage('SKIP_WAITING');
        });
    };
    const vigiar = (worker: ServiceWorker | null) => {
        worker?.addEventListener('statechange', () => {
            // na primeira visita não há versão anterior: não há nada a avisar
            if (worker.state === 'installed' && navigator.serviceWorker.controller) void avaliar(worker);
        });
    };

    navigator.serviceWorker.register('/sw.js').then(registo => {
        if (registo.waiting && navigator.serviceWorker.controller) void avaliar(registo.waiting);
        vigiar(registo.installing);
        registo.addEventListener('updatefound', () => vigiar(registo.installing));
        // uma app instalada pode ficar dias aberta sem recarregar
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') registo.update().catch(() => undefined);
        });
    }).catch((erro: unknown) => console.warn('Service worker não registado:', erro));
}
