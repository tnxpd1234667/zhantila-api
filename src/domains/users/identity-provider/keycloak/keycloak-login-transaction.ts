import type { KeycloakAuthIntent } from "./keycloak-identity";

export interface KeycloakLoginTransaction {
  codeVerifier: string;
  nonce: string;
  createdAt: number;
  intent?: KeycloakAuthIntent;
}
