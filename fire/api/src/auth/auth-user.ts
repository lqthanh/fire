/** The signed-in caller, built from a Keycloak access token on every request. */
export interface AuthUser {
  /** Keycloak user id (`sub`). */
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  /** Realm roles plus the client roles of this API's Keycloak client. */
  roles: string[];
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
