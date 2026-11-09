import type * as Oidc from "openid-client" with {
  "resolution-mode": "import"
};

type OidcModule = typeof import("openid-client", {
  with: { "resolution-mode": "import" }
});

class KeycloakClient {
  private oidcPromise?: Promise<OidcModule>;
  private configurationPromise?: Promise<Oidc.Configuration>;

  private getOidc(): Promise<OidcModule> {
    if (!this.oidcPromise) {
      this.oidcPromise = import("openid-client");
    }

    return this.oidcPromise;
  }

  private async getConfiguration(): Promise<Oidc.Configuration> {
    if (!this.configurationPromise) {
      const oidc = await this.getOidc();

      const issuer = process.env.KEYCLOAK_ISSUER;
      const clientId = process.env.KEYCLOAK_CLIENT_ID;
      const clientSecret = process.env.KEYCLOAK_CLIENT_SECRET;

      if (!issuer || !clientId || !clientSecret) {
        throw new Error(
          "Missing Keycloak environment configuration",
        );
      }

      this.configurationPromise = oidc.discovery(
        new URL(issuer),
        clientId,
        clientSecret,  
        undefined,
        {
            execute: [oidc.allowInsecureRequests],
        },
      );
    }

    return this.configurationPromise;
  }

  async createAuthorizationUrl() {
    const oidc = await this.getOidc();
    const configuration = await this.getConfiguration();

    const codeVerifier = oidc.randomPKCECodeVerifier();

    const codeChallenge =
      await oidc.calculatePKCECodeChallenge(codeVerifier);

    const state = oidc.randomState();
    const nonce = oidc.randomNonce();

    const redirectUri = process.env.KEYCLOAK_CALLBACK_URL;

    if (!redirectUri) {
      throw new Error("Missing KEYCLOAK_CALLBACK_URL");
    }

    const authorizationUrl = oidc.buildAuthorizationUrl(
      configuration,
      {
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid profile email",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        state,
        nonce,
      },
    );

    return {
      authorizationUrl: authorizationUrl.href,
      state,
      nonce,
      codeVerifier,
    };
  }

  async exchangeAuthorizationCode(
    callbackUrl: URL,
    codeVerifier: string,
    expectedState: string,
    expectedNonce: string,
  ) {
    const oidc = await this.getOidc();
    const configuration = await this.getConfiguration();

    return oidc.authorizationCodeGrant(
      configuration,
      callbackUrl,
      {
        pkceCodeVerifier: codeVerifier,
        expectedState,
        expectedNonce,
      },
    );
  }
}

export default new KeycloakClient();
