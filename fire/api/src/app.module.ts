import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { AuthModule } from './auth/auth.module.js';
import { envSchema } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { RulesModule } from './rules/rules.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    DatabaseModule,
    // Order matters: authentication sets the user that authorization reads.
    // Every route needs a valid Keycloak token unless marked @Public(), and
    // every route is denied unless it declares @Can(...) or @Can.Anyone().
    AuthenticationModule.forRoot({}),
    AuthorizationModule.forRoot(),
    AuthModule,
    UsersModule,
    HealthModule,
    RulesModule,
  ],
})
export class AppModule {}
