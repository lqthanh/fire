import { DataSource } from 'typeorm';
import { envSchema } from '../config/env.schema.js';
import { buildDataSourceOptions } from './database.options.js';

/**
 * Entry point of the TypeORM CLI (migration:generate, migration:run, ...).
 * The CLI runs outside Nest, so it reads `.env` and validates it itself.
 */
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: rely on the variables already set in the environment.
}

export default new DataSource(
  buildDataSourceOptions(envSchema.parse(process.env)),
);
