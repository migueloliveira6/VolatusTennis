import { join } from 'node:path';
import { test as base } from '@playwright/test';
import { FRONTEND, iniciar } from './servidor.mjs';

export const NOVO = join(FRONTEND, 'dist');
export const ANTIGO = join(FRONTEND, '.antigo');
type Servidor = Awaited<ReturnType<typeof iniciar>>;

/** Cada teste tem o seu servidor, com o site novo e os dados congelados. */
export const test = base.extend<{ servidor: Servidor }>({
    servidor: async ({}, usar) => {
        const servidor = await iniciar({ casca: NOVO });
        await usar(servidor);
        await servidor.fechar();
    },
});
export { expect } from '@playwright/test';
