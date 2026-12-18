/**
 * Starts the back end of the end-to-end tests (run by Playwright's
 * webServer): the fake Keycloak, a wiped `fire_web_e2e` database and the
 * compiled fire-api (`npm --prefix ../api run build` first). Database
 * credentials come from ../api/.env or FIRE_DB_* variables.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startFakeOidc } from './fake-oidc.ts';
import { E2E, issuer, webOrigin } from './ports.ts';

const apiDir = resolve(import.meta.dirname, '../../../api');
try {
  process.loadEnvFile(resolve(apiDir, '.env'));
} catch {
  // CI: FIRE_DB_* come from the environment.
}
if (E2E.database === (process.env.FIRE_DB_NAME ?? 'fire')) {
  throw new Error(
    'The e2e database must differ from FIRE_DB_NAME: it is wiped',
  );
}

// fire-api's own `pg`, so this package doesn't depend on it.
interface PgClient {
  connect(): Promise<void>;
  query(sql: string): Promise<unknown>;
  end(): Promise<void>;
}
const pg = createRequire(resolve(apiDir, 'package.json'))('pg') as {
  Client: new (config: object) => PgClient;
};
const connection = {
  host: process.env.FIRE_DB_HOST ?? 'localhost',
  port: Number(process.env.FIRE_DB_PORT ?? 5432),
  user: process.env.FIRE_DB_USER ?? 'fire',
  password: process.env.FIRE_DB_PASSWORD,
};
const admin = new pg.Client({ ...connection, database: 'postgres' });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${E2E.database}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${E2E.database}"`);
await admin.end();

const oidc = await startFakeOidc({
  port: E2E.oidcPort,
  clientId: E2E.clientId,
  appOrigin: webOrigin,
});

const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: apiDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'test',
    FIRE_API_PORT: String(E2E.apiPort),
    FIRE_API_SWAGGER_ENABLED: 'false',
    FIRE_DB_NAME: E2E.database,
    FIRE_DB_MIGRATIONS_RUN: 'true',
    FIRE_AUTH_ISSUER: issuer,
    FIRE_AUTH_JWKS_URL: `${issuer}/protocol/openid-connect/certs`,
    FIRE_AUTH_AUDIENCE: 'fire-api',
  },
});

const stop = () => {
  api.kill('SIGTERM');
  oidc.close();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
api.on('exit', (code) => {
  oidc.close();
  process.exit(code ?? 0);
});
