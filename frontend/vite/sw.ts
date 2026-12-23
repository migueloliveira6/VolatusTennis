import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const FORA_DA_CASCA = /\.map$|^img\/og-image\.png$/;

/** Escreve o sw.js com a lista e a versão da casca, e põe a mesma versão numa <meta> do index.html. */
export function serviceWorker(): Plugin {
    let config: ResolvedConfig;
    return {
        name: 'service-worker',
        apply: 'build',
        enforce: 'post',
        configResolved: c => { config = c; },
        generateBundle(_, saida) {
            const html = saida['index.html'];
            if (html?.type !== 'asset') throw new Error('Falta o index.html');

            const casca = new Map<string, string | Uint8Array>();
            for (const ficheiro of Object.values(saida)) casca.set(ficheiro.fileName, ficheiro.type === 'chunk' ? ficheiro.code : ficheiro.source);
            for (const nome of readdirSync(config.publicDir, { recursive: true, withFileTypes: true })) {
                if (!nome.isFile()) continue;
                const caminho = join(nome.parentPath, nome.name);
                casca.set(caminho.slice(config.publicDir.length + 1).replaceAll('\\', '/'), readFileSync(caminho));
            }
            const nomes = [...casca.keys()].filter(nome => !FORA_DA_CASCA.test(nome)).sort();

            // a versão depende só do conteúdo: compilar duas vezes o mesmo dá a mesma
            const modelo = readFileSync(join(config.root, 'src/pwa/sw.modelo.js'), 'utf8');
            const resumo = createHash('sha256').update(modelo);
            for (const nome of nomes) resumo.update(nome).update(casca.get(nome)!);
            const versao = resumo.digest('hex').slice(0, 10);

            html.source = String(html.source).replace('</head>', `    <meta name="versao" content="${versao}">\n</head>`);
            this.emitFile({
                type: 'asset',
                fileName: 'sw.js',
                source: modelo.replace('__VERSAO__', versao).replace('__CASCA__', JSON.stringify(['./', ...nomes], null, 4)),
            });
        },
    };
}
