import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import type { Env } from './config/env.schema.js';

type SwaggerEnv = Pick<Env, 'FIRE_AUTH_ISSUER' | 'FIRE_AUTH_SWAGGER_CLIENT_ID'>;

/** The OpenAPI document of the API, as served at /docs-json. */
export function createOpenApiDocument(
  app: INestApplication,
  env: SwaggerEnv,
): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('FIRE API')
    .setDescription(
      'Firewall rule management API. Errors are Problem Details (RFC 9457): see the `Problem` schema.',
    )
    .setVersion('0.0.1')
    .addBearerAuth();

  if (env.FIRE_AUTH_SWAGGER_CLIENT_ID) {
    // Sign in through the Keycloak login page from Swagger UI.
    const oidc = `${env.FIRE_AUTH_ISSUER}/protocol/openid-connect`;
    builder.addOAuth2({
      type: 'oauth2',
      flows: {
        authorizationCode: {
          authorizationUrl: `${oidc}/auth`,
          tokenUrl: `${oidc}/token`,
          scopes: { openid: 'OpenID Connect' },
        },
      },
    });
  }
  return SwaggerModule.createDocument(app, builder.build());
}

/** Serves Swagger UI at /docs and the OpenAPI document at /docs-json. */
export function setupSwagger(app: INestApplication, env: SwaggerEnv): void {
  const clientId = env.FIRE_AUTH_SWAGGER_CLIENT_ID;
  SwaggerModule.setup('docs', app, () => createOpenApiDocument(app, env), {
    swaggerOptions: {
      persistAuthorization: true,
      ...(clientId && {
        initOAuth: {
          clientId,
          usePkceWithAuthorizationCodeGrant: true,
          scopes: ['openid'],
        },
      }),
    },
  });
}
