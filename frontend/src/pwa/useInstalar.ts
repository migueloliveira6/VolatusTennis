import { useSyncExternalStore } from 'react';

interface PedidoDeInstalacao extends Event { prompt: () => Promise<unknown>; userChoice: Promise<unknown> }

const naApp = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const noIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let pedido: PedidoDeInstalacao | null = null;
const ouvintes = new Set<() => void>();
const guardar = (novo: PedidoDeInstalacao | null) => {
    pedido = novo;
    ouvintes.forEach(avisar => avisar());
};
// o browser pode oferecer a instalação antes de o React estar montado
window.addEventListener('beforeinstallprompt', evento => {
    evento.preventDefault();
    guardar(evento as PedidoDeInstalacao);
});
window.addEventListener('appinstalled', () => guardar(null));

const subscrever = (avisar: () => void) => {
    ouvintes.add(avisar);
    return () => { ouvintes.delete(avisar); };
};

/** Como se instala a app aqui: pelo browser, com instruções (iPhone), ou de forma nenhuma. */
export function useInstalar(): { modo: 'browser'; instalar: () => Promise<void> } | { modo: 'iphone' } | null {
    const atual = useSyncExternalStore(subscrever, () => pedido);
    if (naApp()) return null;
    if (atual) {
        return {
            modo: 'browser',
            instalar: async () => {
                await atual.prompt();
                await atual.userChoice;
                guardar(null); // cada pedido só pode ser usado uma vez
            },
        };
    }
    return noIphone() ? { modo: 'iphone' } : null;
}
