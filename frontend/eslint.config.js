import hooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

export default defineConfig(
    { ignores: ['dist', '.antigo', 'tests/capturas', 'test-results', 'playwright-report'] },
    ts.configs.recommended,
    { files: ['src/**/*.{ts,tsx}'], extends: [hooks.configs.flat.recommended] },
);
