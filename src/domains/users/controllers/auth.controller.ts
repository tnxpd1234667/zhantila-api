import type {
  Request,
  Response,
  NextFunction,
} from "express";
import {
    SESSION_COOKIE_NAME,
    sessionCookieOptions,
} from "../../../Infrastructure/http/Cookie";

import { AuthService } from "../services/auth.service";
import type { CreateUserService } from "../services/createUser.service";
import logger from "../../../cross-cutting/logging/application-logging/logger";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models";
import { AuthCallBackResponse } from "../response-schemas/authCallback.response";

const DEFAULT_LOCATION_ID = "10000000-0000-4000-8000-000000000002";
const DEFAULT_POST_AUTH_REDIRECT_URL = "http://localhost:5173/account";

export class AuthController {
  

  constructor(
    private readonly authService: AuthService,
    private readonly createUserService: CreateUserService,
  ) {}

  async loginWithKeycloak(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const authorizationUrl =
        await this.authService.createKeycloak("login");

      res.redirect(302, authorizationUrl);
    } catch (error) {
      next(error);
    }
  }

  async registerWithKeycloak(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const authorizationUrl =
        await this.authService.createKeycloak("register");

      res.redirect(302, authorizationUrl);
    } catch (error) {
      next(error);
    }
  }

  async keycloakCallback(
    req: Request,
    res: Response<AuthCallBackResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
        const configuredCallback = process.env.KEYCLOAK_CALLBACK_URL;

        if (!configuredCallback) throw new Error(
            "Missing KEYCLOAK_CALLBACK_URL");
      

      // Use the configured callback URI as the trusted base.
      // Only take the query string from the incoming request.
      const callbackUrl = new URL(configuredCallback);
      const incomingUrl = new URL(req.originalUrl, callbackUrl.origin);

      callbackUrl.search = incomingUrl.search;

      const { intent, ...identity } =
        await this.authService.handleKeycloakCallback(callbackUrl);

        

      if (intent === "register") {
        const result = await this.createUserService.createUser({
          ...identity,
          locationId: DEFAULT_LOCATION_ID,
        });

        this.sendCookie(res, result.sessionId);
        res.redirect(302, this.getPostAuthRedirectUrl());

        return;
      }

      const result = await this.authService.handleLogin(identity);

      this.sendCookie(res, result.sessionId);
      res.redirect(302, this.getPostAuthRedirectUrl());
    } catch (error) {
      next(error);
    }    
  }

  private getPostAuthRedirectUrl(): string {
    return (
      process.env.FRONTEND_ACCOUNT_REDIRECT_URL?.trim() ||
      DEFAULT_POST_AUTH_REDIRECT_URL
    );
  }

  private sendCookie(
      res: Response,
      sessionId: string
  ): void {
      res.cookie(
        SESSION_COOKIE_NAME,
        sessionId,
        sessionCookieOptions
    );
  }

  private toPublicUser(user: Users) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      refCode: user.refCode,
      locationId: user.locationId,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
