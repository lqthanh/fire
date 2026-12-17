import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import request from 'supertest';
import { FakeKeycloak, type TestUser } from './fake-keycloak.js';

export const users = {
  admin: {
    sub: 'user-admin',
    username: 'ada',
    name: 'Ada Admin',
    roles: ['rule-admin'],
  },
  registrar: {
    sub: 'user-reg-1',
    username: 'rob',
    name: 'Rob Registrar',
    roles: ['ip-register'],
  },
  otherRegistrar: {
    sub: 'user-reg-2',
    username: 'rita',
    name: 'Rita Registrar',
    roles: ['ip-register'],
  },
  viewer: {
    sub: 'user-viewer',
    username: 'val',
    name: 'Val Viewer',
    roles: [],
  },
} satisfies Record<string, TestUser>;

/**
 * Database used by the e2e tests: FIRE_E2E_DB_NAME (default `fire_e2e`) on
 * the server configured by FIRE_DB_* (env or .env). It is created if
 * missing and its schema is wiped before each test file: never point it at
 * a database whose data you need.
 */
async function resetDatabase(): Promise<void> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Use the environment as it is.
  }
  const database = process.env.FIRE_E2E_DB_NAME ?? 'fire_e2e';
  if (database === (process.env.FIRE_DB_NAME ?? 'fire')) {
    throw new Error(
      'FIRE_E2E_DB_NAME must differ from FIRE_DB_NAME: the e2e tests wipe it',
    );
  }
  const connection = {
    host: process.env.FIRE_DB_HOST ?? 'localhost',
    port: Number(process.env.FIRE_DB_PORT ?? 5432),
    user: process.env.FIRE_DB_USER ?? 'fire',
    password: process.env.FIRE_DB_PASSWORD,
  };

  const admin = new pg.Client({ ...connection, database: 'postgres' });
  await admin.connect();
  const { rowCount } = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [database],
  );
  if (!rowCount) await admin.query(`CREATE DATABASE "${database}"`);
  await admin.end();

  const client = new pg.Client({ ...connection, database });
  await client.connect();
  await client.query(
    'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;',
  );
  await client.end();

  process.env.FIRE_DB_NAME = database;
}

export interface TestContext {
  app: NestExpressApplication;
  keycloak: FakeKeycloak;
  /** A supertest agent for `user`, or anonymous. */
  as(user?: TestUser): ReturnType<typeof request.agent>;
  close(): Promise<void>;
}

/** Boots the compiled app (dist/) against a fresh database, applying the migrations. */
export async function createTestApp(): Promise<TestContext> {
  const keycloak = new FakeKeycloak();
  await keycloak.start();
  await resetDatabase();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    FIRE_DB_MIGRATIONS_RUN: 'true',
    FIRE_API_SWAGGER_ENABLED: 'false',
    FIRE_AUTH_ISSUER: keycloak.issuer,
    FIRE_AUTH_JWKS_URL: keycloak.jwksUrl,
    FIRE_AUTH_AUDIENCE: keycloak.audience,
  });

  // Imported after the environment is set: ConfigModule reads it on import.
  const { AppModule } = await import('../../dist/app.module.js');
  const { configureApp } = await import('../../dist/app.setup.js');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: ['error'],
  });
  configureApp(app);
  await app.init();

  return {
    app,
    keycloak,
    as(user) {
      const agent = request.agent(app.getHttpServer());
      return user
        ? agent.set('Authorization', `Bearer ${keycloak.token(user)}`)
        : agent;
    },
    async close() {
      await app.close();
      await keycloak.stop();
    },
  };
}
