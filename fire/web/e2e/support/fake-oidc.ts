import {
  createHash,
  createSign,
  generateKeyPairSync,
  randomBytes,
} from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { users, type TestUser } from './users.ts';

/**
 * A stand-in for the Keycloak realm `fire`, for end-to-end tests: OIDC
 * discovery, a sign-in page listing the test users, authorization code +
 * PKCE, refresh tokens, JWKS and logout. Like Keycloak, a session cookie
 * signs the user straight back in on the next visit until they log out.
 * Access tokens are shaped like
 * Keycloak's (client roles under resource_access["fire-api"]), so fire-api
 * verifies them for real.
 */
export interface FakeOidcOptions {
  port: number;
  clientId: string;
  /** Origin of the web app: the only allowed redirect and CORS origin. */
  appOrigin: string;
  audience?: string;
  accessTokenSeconds?: number;
}

interface PendingCode {
  user: TestUser;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  nonce: string | null;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function startFakeOidc(options: FakeOidcOptions): Promise<Server> {
  const { port, clientId, appOrigin } = options;
  const audience = options.audience ?? 'fire-api';
  const lifetime = options.accessTokenSeconds ?? 300;
  const issuer = `http://localhost:${port}/realms/fire`;
  const oidc = `${issuer}/protocol/openid-connect`;
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = {
    ...keys.publicKey.export({ format: 'jwk' }),
    kid: 'e2e',
    alg: 'RS256',
    use: 'sig',
  };
  const codes = new Map<string, PendingCode>();
  const refreshTokens = new Map<string, TestUser>();

  const sign = (claims: Record<string, unknown>) => {
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const data = `${encode({ alg: 'RS256', typ: 'JWT', kid: 'e2e' })}.${encode(claims)}`;
    return `${data}.${createSign('RSA-SHA256').update(data).sign(keys.privateKey, 'base64url')}`;
  };

  const tokens = (user: TestUser, nonce: string | null) => {
    const now = Math.floor(Date.now() / 1000);
    const common = {
      iss: issuer,
      sub: user.sub,
      iat: now,
      exp: now + lifetime,
    };
    const profile = {
      preferred_username: user.username,
      name: user.name,
      email: `${user.username}@example.com`,
    };
    const refreshToken = randomBytes(24).toString('base64url');
    refreshTokens.set(refreshToken, user);
    return {
      access_token: sign({
        ...common,
        ...profile,
        typ: 'Bearer',
        azp: clientId,
        aud: [audience, 'account'],
        realm_access: { roles: ['default-roles-fire'] },
        resource_access: { [audience]: { roles: user.roles } },
      }),
      id_token: sign({
        ...common,
        ...profile,
        typ: 'ID',
        aud: clientId,
        ...(nonce && { nonce }),
      }),
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: lifetime,
      scope: 'openid profile email',
    };
  };

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(body));
  };

  const readForm = async (req: IncomingMessage) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    return new URLSearchParams(body);
  };

  const SESSION_COOKIE = 'FAKE_KEYCLOAK_SESSION';
  const sessionUser = (req: IncomingMessage) => {
    const match = new RegExp(`${SESSION_COOKIE}=([\\w-]+)`).exec(
      req.headers.cookie ?? '',
    );
    return Object.values(users).find((u) => u.username === match?.[1]);
  };

  const issueCode = (
    res: ServerResponse,
    user: TestUser,
    params: URLSearchParams,
  ) => {
    const redirectUri = params.get('redirect_uri')!;
    const code = randomBytes(24).toString('base64url');
    codes.set(code, {
      user,
      clientId: params.get('client_id') ?? '',
      redirectUri,
      codeChallenge: params.get('code_challenge') ?? '',
      nonce: params.get('nonce'),
    });
    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    target.searchParams.set('state', params.get('state') ?? '');
    res.writeHead(302, {
      Location: target.toString(),
      'Set-Cookie': `${SESSION_COOKIE}=${user.username}; Path=/realms/fire; HttpOnly; SameSite=Lax`,
    });
    res.end();
  };

  const allowedRedirect = (uri: string | null) => {
    try {
      return uri !== null && new URL(uri).origin === appOrigin;
    } catch {
      return false;
    }
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', issuer);
    res.setHeader('Access-Control-Allow-Origin', appOrigin);
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();

    switch (url.pathname) {
      case '/realms/fire/.well-known/openid-configuration':
        return json(res, 200, {
          issuer,
          authorization_endpoint: `${oidc}/auth`,
          token_endpoint: `${oidc}/token`,
          userinfo_endpoint: `${oidc}/userinfo`,
          end_session_endpoint: `${oidc}/logout`,
          jwks_uri: `${oidc}/certs`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
          id_token_signing_alg_values_supported: ['RS256'],
          subject_types_supported: ['public'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
        });

      case '/realms/fire/protocol/openid-connect/certs':
        return json(res, 200, { keys: [jwk] });

      case '/realms/fire/protocol/openid-connect/auth': {
        const params = url.searchParams;
        if (
          params.get('client_id') !== clientId ||
          !allowedRedirect(params.get('redirect_uri'))
        ) {
          return json(res, 400, { error: 'invalid_request' });
        }
        if (
          params.get('code_challenge_method') !== 'S256' ||
          !params.get('code_challenge')
        ) {
          return json(res, 400, {
            error: 'invalid_request',
            error_description: 'PKCE required',
          });
        }
        const signedIn = sessionUser(req);
        if (signedIn && params.get('prompt') !== 'login')
          return issueCode(res, signedIn, params);
        const hidden = [...params]
          .map(
            ([k, v]) =>
              `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(v)}">`,
          )
          .join('');
        const buttons = Object.values(users)
          .map(
            (u) =>
              `<button name="username" value="${u.username}">Sign in as ${u.username} (${u.roles.join(', ') || 'no role'})</button>`,
          )
          .join('<br>');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return void res.end(
          `<!doctype html><title>Sign in to fire</title><h1>Sign in to fire (test)</h1><form method="post" action="${oidc}/login">${hidden}${buttons}</form>`,
        );
      }

      case '/realms/fire/protocol/openid-connect/login': {
        const form = await readForm(req);
        const user = Object.values(users).find(
          (u) => u.username === form.get('username'),
        );
        if (!user || !allowedRedirect(form.get('redirect_uri'))) {
          return json(res, 400, { error: 'invalid_request' });
        }
        return issueCode(res, user, form);
      }

      case '/realms/fire/protocol/openid-connect/token': {
        const form = await readForm(req);
        if (form.get('grant_type') === 'authorization_code') {
          const pending = codes.get(form.get('code') ?? '');
          codes.delete(form.get('code') ?? '');
          const verifier = form.get('code_verifier') ?? '';
          const challenge = createHash('sha256')
            .update(verifier)
            .digest('base64url');
          if (
            !pending ||
            pending.clientId !== form.get('client_id') ||
            pending.redirectUri !== form.get('redirect_uri') ||
            pending.codeChallenge !== challenge
          ) {
            return json(res, 400, { error: 'invalid_grant' });
          }
          return json(res, 200, tokens(pending.user, pending.nonce));
        }
        if (form.get('grant_type') === 'refresh_token') {
          const user = refreshTokens.get(form.get('refresh_token') ?? '');
          if (!user) return json(res, 400, { error: 'invalid_grant' });
          return json(res, 200, tokens(user, null));
        }
        return json(res, 400, { error: 'unsupported_grant_type' });
      }

      case '/realms/fire/protocol/openid-connect/userinfo':
        return json(res, 401, { error: 'not_supported' });

      case '/realms/fire/protocol/openid-connect/logout': {
        const target = url.searchParams.get('post_logout_redirect_uri');
        res.writeHead(302, {
          Location: allowedRedirect(target) ? target! : appOrigin,
          'Set-Cookie': `${SESSION_COOKIE}=; Path=/realms/fire; Max-Age=0`,
        });
        return void res.end();
      }

      default:
        return json(res, 404, { error: 'not_found' });
    }
  });

  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}
