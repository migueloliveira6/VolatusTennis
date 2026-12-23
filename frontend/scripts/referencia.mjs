// Congela, a partir do gh-pages, os dados reais e o site antigo usados nos testes. Só lê do git.
// Com --casca repõe só o site antigo (.antigo/), que não está no repositório; os dados estão em tests/dados/.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICADO = '0357601e4ff9e82b97ad19462ae5695419b27a4b';
// status.json de cada dia; em 22/06 o ficheiro ainda não existia
const DIAS = { '2026-06-22': null, '2026-10-20': 'b134b65', '2026-11-24': '149d7ec', '2026-12-16': PUBLICADO };
const SO_CASCA = process.argv.includes('--casca');
const CASCA = ['index.html', 'sw.js', 'site.webmanifest', 'favicon.ico', 'css', 'js', 'img', 'fonts'];

const git = (...args) => execFileSync('git', args, { cwd: RAIZ, maxBuffer: 64 * 1024 * 1024 });
const ler = (commit, caminho) => git('show', `${commit}:${caminho}`);
const gravar = (destino, conteudo) => {
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, conteudo);
};

if (!SO_CASCA) {
    const dados = join(RAIZ, 'tests', 'dados');
    for (const nome of ['global_stats', 'accuracy_by_date', 'accuracy_by_confidence', 'track_record']) {
        gravar(join(dados, 'comum', 'analytics', `${nome}.json`), ler(PUBLICADO, `analytics/${nome}.json`));
    }
    gravar(join(dados, 'comum', 'analytics', 'clustering_dashboard.json.gz'),
        gzipSync(ler(PUBLICADO, 'analytics/clustering_dashboard.json'), { level: 9 }));
    for (const nome of ['top10_by_surface', 'elo_trends']) {
        gravar(join(dados, 'comum', 'data', `${nome}.json`), ler(PUBLICADO, `data/${nome}.json`));
    }
    for (const [dia, commit] of Object.entries(DIAS)) {
        gravar(join(dados, 'dias', dia, 'predictions.json'), ler(PUBLICADO, `predicts/history/predictions_${dia}.json`));
        if (commit) gravar(join(dados, 'dias', dia, 'status.json'), ler(commit, 'predicts/status.json'));
    }
}

const antigo = join(RAIZ, '.antigo');
rmSync(antigo, { recursive: true, force: true });
const ficheiros = git('ls-tree', '-r', '--name-only', PUBLICADO, '--full-tree', '--', ...CASCA)
    .toString().trim().split('\n');
for (const ficheiro of ficheiros) gravar(join(antigo, ficheiro), ler(PUBLICADO, ficheiro));
console.log(`${SO_CASCA ? '' : `Dados de ${Object.keys(DIAS).length} dias. `}${ficheiros.length} ficheiros do site antigo.`);
