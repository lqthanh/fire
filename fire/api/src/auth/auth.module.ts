import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { KeycloakJwtProvider } from './keycloak-jwt.provider.js';

@Module({
  controllers: [AuthController],
  providers: [KeycloakJwtProvider],
})
export class AuthModule {}
