export interface KeycloakIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  displayName?: string;
}

export type KeycloakAuthIntent = "login" | "register";
