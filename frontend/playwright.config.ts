import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    testMatch: '*.e2e.ts',
    fullyParallel: true,
    workers: process.env.CI ? 3 : 6,
    forbidOnly: !!process.env.CI,
    timeout: 20_000,
    expect: { timeout: 4_000 },
    reporter: [['list']],
    use: {
        browserName: 'chromium',
        channel: 'chrome',
        locale: 'pt-PT',
        viewport: { width: 1440, height: 900 },
        contextOptions: { reducedMotion: 'reduce' },
        serviceWorkers: 'block',
        actionTimeout: 4_000,
        navigationTimeout: 8_000,
    },
});
