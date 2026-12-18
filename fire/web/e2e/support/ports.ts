/** Ports of the end-to-end stack (all on localhost), apart from the dev ones. */
export const E2E = {
  webPort: 41425,
  apiPort: 41426,
  oidcPort: 41427,
  clientId: 'fire-web',
  database: 'fire_web_e2e',
} as const;

export const webOrigin = `http://localhost:${E2E.webPort}`;
export const issuer = `http://localhost:${E2E.oidcPort}/realms/fire`;
