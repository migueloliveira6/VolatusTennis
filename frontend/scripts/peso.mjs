// Falha se o JavaScript que a primeira página carrega passar do limite (comprimido).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMITE_KB = Number(process.argv[2] ?? 100);
const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(m => m[1]);
if (!scripts.length) throw new Error('O index.html não tem scripts: a compilação mudou de formato?');
const total = scripts.reduce((soma, nome) => soma + gzipSync(readFileSync(join(DIST, nome))).length, 0) / 1024;
console.log(`JavaScript inicial: ${total.toFixed(1)} KB de ${LIMITE_KB} KB (${scripts.join(', ')})`);
process.exit(total > LIMITE_KB ? 1 : 0);
