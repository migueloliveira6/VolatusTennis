// Serve o site compilado com os dados de um dia de teste: npm run ver -- 2026-10-20
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FRONTEND, iniciar } from '../tests/servidor.mjs';

const dias = readdirSync(join(FRONTEND, 'tests', 'dados', 'dias'));
const dia = process.argv[2] ?? '2026-10-20';
const casca = join(FRONTEND, 'dist');
if (!dias.includes(dia)) {
    console.error(`Não há dados de ${dia}. Dias de teste: ${dias.join(', ')}`);
    process.exit(1);
}
if (!existsSync(join(casca, 'index.html'))) {
    console.error('Falta compilar: npm run build');
    process.exit(1);
}
const { url } = await iniciar({ casca, dia, porta: Number(process.env.PORT ?? 4173) });
console.log(`${url} com as previsões de ${dia}`);
