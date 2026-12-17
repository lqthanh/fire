import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Env } from './config/env.schema.js';

/** Serves Swagger UI at /docs and the OpenAPI document at /docs-json. */
export function setupSwagger(
  app: INestApplication,
  env: Pick<Env, 'FIRE_AUTH_ISSUER' | 'FIRE_AUTH_SWAGGER_CLIENT_ID'>,
): void {
  const builder = new DocumentBuilder()
    .setTitle('FIRE API')
    .setDescription('Firewall rule management API')
    .setVersion('0.0.1')
    .addBearerAuth();

  const clientId = env.FIRE_AUTH_SWAGGER_CLIENT_ID;
  if (clientId) {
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

  SwaggerModule.setup(
    'docs',
    app,
    () => SwaggerModule.createDocument(app, builder.build()),
    {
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
    },
  );
}
