import { randomUUID } from "node:crypto";
import KeycloakClient from "../identity-provider/keycloak/KeycloakClient";
import type {
  KeycloakAuthIntent,
  KeycloakIdentity,
} from "../identity-provider/keycloak/keycloak-identity";
import type { KeycloakLoginTransaction } from "../identity-provider/keycloak/keycloak-login-transaction";
import {
  InvalidIdentityError,
  SessionCreationError,
  UserNotFoundError,
} from "../errors/user.errors";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { AuthRepository, keycloakParams } from "../repositories/auth.repository";
import { UserRepository } from "../repositories/user.repository";

export interface KeycloakCallbackResult extends KeycloakIdentity {
  intent: KeycloakAuthIntent;
}

export interface LoginResult {
  user: Users;
  sessionId: string;
}

export class AuthService {
    constructor (
        private readonly authRepository: AuthRepository,
        private readonly userRepository: UserRepository
    ){}

    async createKeycloak(
        intent: KeycloakAuthIntent,
    ): Promise<string> {
        const {
            authorizationUrl,
            state,
            nonce,
            codeVerifier,
        } = await KeycloakClient.createAuthorizationUrl();

        const transaction: KeycloakLoginTransaction = {
            codeVerifier,
            nonce,
            createdAt: Date.now(),
            intent,
        };

        await this.authRepository.createKeycloak({
            state,
            transaction,
        });

        return authorizationUrl;
    } 

    async handleKeycloakCallback(
        callbackUrl: URL,
    ): Promise<KeycloakCallbackResult> {
        const state = callbackUrl.searchParams.get("state");
        const authorizationCode = callbackUrl.searchParams.get("code");

        if (!state) throw new Error("Missing Keycloak state");
        

        if (!authorizationCode) {
            const providerError = callbackUrl.searchParams.get("error");

            throw new Error(
                providerError
                ? `Keycloak authentication failed: ${providerError}`
                : "Missing Keycloak authorization code",
            );
        }

        const transaction =
        await this.authRepository.consumeKeycloak(state);

        if (!transaction) throw new Error(
            "Keycloak login transaction expired or already consumed",);
        

        const tokens = await KeycloakClient.exchangeAuthorizationCode(
            callbackUrl,
            transaction.codeVerifier,
            state,
            transaction.nonce,
        );

        // The ID token has already been validated by openid-client.
        const claims = tokens.claims();

        if (!claims) throw new Error("Keycloak did not return an ID token");

        const getStringClaim = (claim: string): string | undefined => {
            const value = claims[claim];
            return typeof value === "string" ? value : undefined;
        };

        const subject = getStringClaim("sub");
        const email = getStringClaim("email");

        if (!subject) {
            throw new InvalidIdentityError(
                "Keycloak did not return a subject claim",
            );
        }

        if (!email) {
            throw new InvalidIdentityError(
                "Keycloak did not return an email claim",
            );
        }

        return {
            intent: transaction.intent ?? "login",
            subject,
            email,
            emailVerified: claims.email_verified === true,
            firstName: getStringClaim("given_name"),
            lastName: getStringClaim("family_name"),
            displayName:
                getStringClaim("name") ??
                getStringClaim("preferred_username"),
        };
    }

    async handleLogin(identity: KeycloakIdentity): Promise<LoginResult> {
        const user =
            await this.userRepository.findByKeycloakSubject(
                identity.subject,
            );

        if (!user) {
            throw new UserNotFoundError();
        }

        const permissions =
            await this.userRepository.getUserPermissions(user.id);

        const sessionId = randomUUID();

        await this.createSession(sessionId, user.id, permissions);

        return { user, sessionId };
    }

    private async createSession(
        sessionId: string,
        userId: string,
        permissions: string[],
    ): Promise<void> {
        try {
            await this.authRepository.storeSession({
                sessionId,
                userId,
                permissions,
                createdAt: Date.now(),
            });
        } catch (error) {
            throw new SessionCreationError(error);
        }
    }
}
