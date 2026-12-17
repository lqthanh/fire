import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Env } from '../config/env.schema.js';
import { buildDataSourceOptions } from './database.options.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...buildDataSourceOptions({
          FIRE_DB_HOST: config.get('FIRE_DB_HOST', { infer: true }),
          FIRE_DB_PORT: config.get('FIRE_DB_PORT', { infer: true }),
          FIRE_DB_NAME: config.get('FIRE_DB_NAME', { infer: true }),
          FIRE_DB_USER: config.get('FIRE_DB_USER', { infer: true }),
          FIRE_DB_PASSWORD: config.get('FIRE_DB_PASSWORD', { infer: true }),
          FIRE_DB_MIGRATIONS_RUN: config.get('FIRE_DB_MIGRATIONS_RUN', {
            infer: true,
          }),
          FIRE_DB_LOGGING: config.get('FIRE_DB_LOGGING', { infer: true }),
        }),
        // The app registers the entities its modules declare with forFeature();
        // the glob in the shared options is for the TypeORM CLI.
        entities: [],
        autoLoadEntities: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
