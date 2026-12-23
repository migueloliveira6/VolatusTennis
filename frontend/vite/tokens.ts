import type { Plugin } from 'vite';
import { cssDosTokens } from '../src/tokens.ts';

/** Põe os tokens no <head> como variáveis CSS, antes de qualquer folha de estilos. */
export const tokensCss = (): Plugin => ({
    name: 'tokens-css',
    transformIndexHtml: () => [{ tag: 'style', children: cssDosTokens(), injectTo: 'head-prepend' }],
});
