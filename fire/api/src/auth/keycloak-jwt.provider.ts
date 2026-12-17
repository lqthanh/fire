import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
  type AuthenticationResult,
} from '@nestjs/authentication';
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from 'jose';
import type { Env } from '../config/env.schema.js';
import type { AuthUser } from './auth-user.js';

export interface KeycloakClaims extends JWTPayload {
  typ?: string;
  preferred_username?: string;
  email?: string;
  name?: string;
  realm_access?: { roles?: string[] };
  resource_access?: Record<string, { roles?: string[] }>;
}

const CHALLENGE = 'Bearer realm="fire-api"';

/**
 * Maps verified Keycloak access-token claims to the caller.
 * Returns `null` for anything that is not an access token with a subject.
 */
export function toAuthUser(
  claims: KeycloakClaims,
  audience: string,
): AuthUser | null {
  // Keycloak marks access tokens with typ "Bearer"; ID and refresh tokens are refused.
  if (!claims.sub || claims.typ !== 'Bearer') return null;

  const realmRoles = claims.realm_access?.roles ?? [];
  const clientRoles = claims.resource_access?.[audience]?.roles ?? [];

  return {
    id: claims.sub,
    username: claims.preferred_username ?? claims.sub,
    email: claims.email ?? null,
    name: claims.name ?? null,
    roles: [...new Set([...realmRoles, ...clientRoles])],
  };
}

/**
 * Authenticates `Authorization: Bearer <access token>` issued by Keycloak:
 * the signature is checked against the realm's JWKS, then `iss`, `aud` and
 * `exp`. This API issues no tokens of its own.
 *
 * Uses `jose` rather than `JwtBearerProvider`, whose JWKS client only accepts
 * https URLs: inside the docker network Keycloak is reached over plain http.
 */
@Injectable()
export class KeycloakJwtProvider extends AuthenticationProvider<
  AuthUser,
  KeycloakClaims
> {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly issuer: string;
  private readonly audience: string;

  constructor(
    config: ConfigService<Env, true>,
    registry: AuthenticationRegistry,
  ) {
    super();
    this.jwks = createRemoteJWKSet(
      new URL(config.get('FIRE_AUTH_JWKS_URL', { infer: true })),
    );
    this.issuer = config.get('FIRE_AUTH_ISSUER', { infer: true });
    this.audience = config.get('FIRE_AUTH_AUDIENCE', { infer: true });
    registry.registerProvider(this);
  }

  async authenticate(
    context: ExecutionContext,
  ): Promise<AuthenticationResult<AuthUser, KeycloakClaims> | null> {
    const header = this.header(context, 'authorization');
    if (!header?.toLowerCase().startsWith('bearer ')) return null; // no credentials: the guard answers 401

    let claims: KeycloakClaims;
    try {
      ({ payload: claims } = await jwtVerify<KeycloakClaims>(
        header.slice(7).trim(),
        this.jwks,
        {
          issuer: this.issuer,
          audience: this.audience,
          algorithms: ['RS256'],
          clockTolerance: 30,
        },
      ));
    } catch (error) {
      // Keycloak unreachable is an outage (500), not a bad token (401).
      if (
        !(error instanceof errors.JOSEError) ||
        error instanceof errors.JWKSTimeout
      )
        throw error;
      throw new AuthenticationError('Invalid or expired token', {
        challenge: `${CHALLENGE}, error="invalid_token"`,
        cause: error,
      });
    }

    const user = toAuthUser(claims, this.audience);
    if (!user) {
      throw new AuthenticationError('Not an access token', {
        challenge: `${CHALLENGE}, error="invalid_token"`,
      });
    }
    return { user, session: claims };
  }

  challenge(): string {
    return CHALLENGE;
  }
}
