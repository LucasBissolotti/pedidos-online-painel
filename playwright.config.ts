import { defineConfig } from '@playwright/test';
import { browserChannel } from './scripts/browser-channel.mjs';

const PORT = 4313;
// o mesmo caminho base da publicação no GitHub Pages
const baseURL = `http://localhost:${PORT}/pedidos-online-painel/`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    channel: browserChannel(),
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && node scripts/serve.mjs',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
