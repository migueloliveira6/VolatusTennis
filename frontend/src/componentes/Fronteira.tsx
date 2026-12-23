import { Component, type ReactNode } from 'react';
import { EstadoPainel } from './EstadoPainel';

/** Apanha falhas ao carregar ou desenhar um separador, para o resto do site continuar a funcionar. */
export class Fronteira extends Component<{ children: ReactNode }, { falhou: boolean }> {
    override state = { falhou: false };

    static getDerivedStateFromError() {
        return { falhou: true };
    }

    override render() {
        if (!this.state.falhou) return this.props.children;
        // recarregar traz também uma versão nova do site, se foi publicada entretanto
        return <EstadoPainel estado="erro" mensagem="Não foi possível abrir este separador. Verifique a ligação e tente de novo."
            aoRepetir={() => location.reload()} />;
    }
}
