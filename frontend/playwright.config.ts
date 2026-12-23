import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    testMatch: '*.e2e.ts',
    fullyParallel: true,
    workers: 4,
    timeout: 20_000,
    reporter: [['list']],
    use: {
        browserName: 'chromium',
        channel: 'chrome',
        locale: 'pt-PT',
        viewport: { width: 1440, height: 900 },
        contextOptions: { reducedMotion: 'reduce' },
        serviceWorkers: 'block',
    },
});
