import { defineConfig, devices } from '@playwright/test';
import { E2E, issuer, webOrigin } from './e2e/support/ports';

/**
 * End-to-end tests: the built app (vite preview) against the real fire-api
 * and Postgres, signed in through a fake Keycloak (e2e/support/fake-oidc.ts).
 * Needs Postgres (see ../api/.env) and `npm --prefix ../api run build`.
 *
 * E2E_EXTERNAL_WEB=1: don't start vite preview; test the app already served
 * on the web port (e.g. the nginx of the Docker image, with its headers).
 */
const externalWeb = !!process.env.E2E_EXTERNAL_WEB;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: webOrigin,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/support/start-stack.ts',
      url: `http://localhost:${E2E.apiPort}/ready`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    ...(externalWeb
      ? []
      : [
          {
            command: `npx vite build --mode e2e && npx vite preview --port ${E2E.webPort} --strictPort`,
            url: webOrigin,
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
              VITE_API_URL: '',
              VITE_AUTH_AUTHORITY: issuer,
              VITE_AUTH_CLIENT_ID: E2E.clientId,
              VITE_DEV_API_PROXY: `http://localhost:${E2E.apiPort}`,
            },
          },
        ]),
  ],
});
