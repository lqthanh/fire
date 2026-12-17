import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { KeycloakJwtProvider } from './keycloak-jwt.provider.js';
import { RolePolicy } from './role.policy.js';

@Module({
  controllers: [AuthController],
  providers: [KeycloakJwtProvider, RolePolicy],
})
export class AuthModule {}
