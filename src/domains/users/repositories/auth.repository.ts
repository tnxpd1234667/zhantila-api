import type Redis from "ioredis";
import { KeycloakLoginTransaction } from "../identity-provider/keycloak/keycloak-login-transaction";


export type keycloakParams = {
    state: string,
    transaction: KeycloakLoginTransaction,
}

export type StoreSessionParams = {
  sessionId: string;
  userId: string;
  permissions: string[];
  createdAt: number;
  authorizationVersion?: number;
}

export class AuthRepository {
    private readonly loginTransactionTTL = 300;
    private readonly sessionTTL =
        Number(process.env.SESSION_TTL_SECONDS) || 60 * 60 * 24 * 7;

    private readonly sessionKeyPrefix = "session";

    constructor (private readonly redis: Redis) {}

    async createKeycloak(param: keycloakParams) {
        const redisKey = `keycloak:login:${param.state}`;

        const result = await this.redis.set(
            redisKey,
            JSON.stringify(param.transaction),
            "EX",
            this.loginTransactionTTL,
            "NX"
        );

        if (result !== "OK") throw new Error("Unable to create keycloak login transaction");

    }

    async consumeKeycloak(state: string): Promise<KeycloakLoginTransaction | null> {
        const redisKey = `keycloak:login:${state}`;

        const result = await this.redis.getdel(redisKey);

        if (!result) return null;
        return JSON.parse(result);
    }

    async storeSession(params: StoreSessionParams): Promise<void>;
      async storeSession(
        sessionId: string,
        userId: string,
        permissions: string[],
        createdAt: number,
        authorizationVersion?: number,
      ): Promise<void>;
      async storeSession(
        paramsOrSessionId: StoreSessionParams | string,
        userId?: string,
        permissions?: string[],
        createdAt?: number,
        authorizationVersion?: number,
      ): Promise<void> {
        const params: StoreSessionParams =
          typeof paramsOrSessionId === "string"
            ? {
                sessionId: paramsOrSessionId,
                userId: userId as string,
                permissions: permissions as string[],
                createdAt: createdAt as number,
                authorizationVersion,
              }
            : paramsOrSessionId;
    
        const key = `${this.sessionKeyPrefix}:${params.sessionId}`;
    
        const value = JSON.stringify({
          userId: params.userId,
          permissions: params.permissions,
          createdAt: params.createdAt,
          authorizationVersion: params.authorizationVersion ?? 1,
        });
    
        const result = await this.redis.set(
          key,
          value,
          "EX",
          this.sessionTTL,
        );
    
        if (result !== "OK") {
          throw new Error("Unable to store session");
        }
      }
}
