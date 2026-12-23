// Lint, tipos e testes unitários em paralelo. Falha se algum falhar.
import { spawn } from 'node:child_process';

const correr = script => new Promise(resolve => {
    const processo = spawn(`npm run --silent ${script}`, { shell: true });
    let saida = '';
    processo.stdout.on('data', d => { saida += d; });
    processo.stderr.on('data', d => { saida += d; });
    processo.on('close', codigo => resolve({ script, codigo, saida }));
});

const resultados = await Promise.all(['lint', 'tipos', 'test'].map(correr));
for (const { script, codigo, saida } of resultados) {
    console.log(`${codigo === 0 ? 'OK   ' : 'FALHA'} ${script}`);
    if (codigo !== 0 || script === 'test') console.log(saida.trim());
}
process.exit(resultados.some(r => r.codigo !== 0) ? 1 : 0);
