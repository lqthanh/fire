import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from '../common/database/snake-naming.strategy.js';
import type { Env } from '../config/env.schema.js';

/**
 * TypeORM options shared by the Nest app (TypeOrmModule) and the TypeORM CLI
 * (data-source.ts), so both see the same entities and migrations.
 *
 * Paths are resolved from this file: under `dist/` they match the compiled
 * `.js` files, which is what both the app and the CLI load.
 */
export type DatabaseEnv = Pick<
  Env,
  | 'FIRE_DB_HOST'
  | 'FIRE_DB_PORT'
  | 'FIRE_DB_NAME'
  | 'FIRE_DB_USER'
  | 'FIRE_DB_PASSWORD'
  | 'FIRE_DB_MIGRATIONS_RUN'
  | 'FIRE_DB_LOGGING'
>;

export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  const root = join(import.meta.dirname, '..');

  return {
    type: 'postgres',
    host: env.FIRE_DB_HOST,
    port: env.FIRE_DB_PORT,
    database: env.FIRE_DB_NAME,
    username: env.FIRE_DB_USER,
    password: env.FIRE_DB_PASSWORD,
    entities: [join(root, '**/*.entity.js')],
    migrations: [join(root, 'database/migrations/*.js')],
    migrationsTableName: 'migrations',
    namingStrategy: new SnakeNamingStrategy(),
    // gen_random_uuid() is built into PostgreSQL 13+: no uuid-ossp extension needed.
    uuidExtension: 'pgcrypto',
    migrationsRun: env.FIRE_DB_MIGRATIONS_RUN,
    // Never let TypeORM alter the schema on its own: every change is a migration.
    synchronize: false,
    logging: env.FIRE_DB_LOGGING,
  };
}
