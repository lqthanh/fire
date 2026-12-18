import { createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface TestUser {
  sub: string;
  username: string;
  name: string;
  roles: string[];
}

/**
 * Stands in for the Keycloak realm: serves a JWKS on 127.0.0.1 and signs
 * access tokens shaped like Keycloak's, so the real token verification runs.
 */
export class FakeKeycloak {
  readonly audience = 'fire-api';
  private readonly keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  private server?: Server;
  private port = 0;

  get issuer(): string {
    return `http://127.0.0.1:${this.port}/realms/fire`;
  }

  get jwksUrl(): string {
    return `${this.issuer}/protocol/openid-connect/certs`;
  }

  async start(): Promise<void> {
    const jwk = {
      ...this.keys.publicKey.export({ format: 'jwk' }),
      kid: 'test',
      alg: 'RS256',
      use: 'sig',
    };
    this.server = createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise<void>((resolve) =>
      this.server!.listen(0, '127.0.0.1', resolve),
    );
    this.port = (this.server.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server?.close(resolve));
  }

  token(user: TestUser): string {
    return this.sign(this.claims(user));
  }

  /** The claims of a Keycloak access token for `user`. */
  claims(user: TestUser): Record<string, unknown> {
    const now = Math.floor(Date.now() / 1000);
    return {
      iss: this.issuer,
      aud: [this.audience, 'account'],
      sub: user.sub,
      typ: 'Bearer',
      iat: now,
      exp: now + 300,
      preferred_username: user.username,
      name: user.name,
      email: `${user.username}@example.com`,
      realm_access: { roles: ['default-roles-fire'] },
      resource_access: { [this.audience]: { roles: user.roles } },
    };
  }

  /**
   * Signs any claims with the realm key, or with `options.key` (a key the
   * API doesn't trust), to build forged or malformed tokens in tests.
   */
  sign(
    claims: Record<string, unknown>,
    options: { key?: KeyObject; header?: Record<string, unknown> } = {},
  ): string {
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = options.header ?? { alg: 'RS256', typ: 'JWT', kid: 'test' };
    const data = `${encode(header)}.${encode(claims)}`;
    const key = options.key ?? this.keys.privateKey;
    return `${data}.${createSign('RSA-SHA256').update(data).sign(key, 'base64url')}`;
  }
}
