import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { AuthService, KeycloakCallbackResult } from "../../../services/auth.service";
import { AuthRepository } from "../../../repositories/auth.repository";
import { UserRepository } from "../../../repositories/user.repository";
import { KeycloakAuthIntent, KeycloakIdentity } from "../../../identity-provider/keycloak/keycloak-identity";
import KeycloakClient from "../../../identity-provider/keycloak/KeycloakClient";
import { Users } from "../../../../../Infrastructure/postgres-sequelize/models";

describe("AuthService", () => {
    let authService: AuthService;

    let authRepository: jest.Mocked<AuthRepository>;
    let userRepository: jest.Mocked<UserRepository>;

    beforeEach(() => {
        authRepository = {
            createKeycloak: jest.fn(),
            consumeKeycloak: jest.fn(),
            storeSession: jest.fn(),
        } as unknown as jest.Mocked<AuthRepository>;

        userRepository = {
            findByKeycloakSubject: jest.fn(),
            getUserPermissions: jest.fn(),
        } as unknown as jest.Mocked<UserRepository>;

        authService = new AuthService(
        authRepository,
        userRepository,
        );
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("creates a keycloak transaction url and stores the login transaction", async () => {
        const intent = "login" as KeycloakAuthIntent;
        const authorizationUrl = 'http://zhantila.keycloak.com/login';

        const authorizationData = {
            authorizationUrl,
            state: "test-state",
            nonce: "test-nonce",
            codeVerifier: "test-code-verifier"
        }

        jest
            .spyOn(KeycloakClient, "createAuthorizationUrl")
            .mockResolvedValue(authorizationData)

        authRepository.createKeycloak.mockResolvedValue(undefined);

        const result = await authService.createKeycloak(intent);

        expect(result).toBe(authorizationUrl);

        expect(KeycloakClient.createAuthorizationUrl).toHaveBeenCalled();

        expect(authRepository.createKeycloak).toHaveBeenCalledWith({
            state: "test-state",
            transaction: expect.objectContaining({
                codeVerifier: "test-code-verifier",
                nonce: "test-nonce",
                intent,
            })
        })
    });

    it("throws when a callback URL is missing a state", async () =>{
        const callbackUrl = new URL(
            "http://localhost:5000/auth/callback",
        );

        await expect(
            authService.handleKeycloakCallback(callbackUrl)
        ).rejects.toThrow("Missing Keycloak state");
    });

    it("throws when a callback URL is missing a code", async () => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&error=access_denied"
        );

        await expect(
            authService.handleKeycloakCallback(callbackURL)
        ).rejects.toThrow("Keycloak authentication failed: access_denied");
    });

    it("throws when transaction is missing", async () => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&code=test-code"
        );

        authRepository.consumeKeycloak.mockResolvedValue(null);

        await expect(
            authService.handleKeycloakCallback(callbackURL)
        ).rejects.toThrow("Keycloak login transaction expired or already consumed")

        expect(authRepository.consumeKeycloak).toHaveBeenCalledWith("test-state");
    });

    it("throws when claims are missing", async() => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&code=test-code"
        );

        authRepository.consumeKeycloak.mockResolvedValue({
            codeVerifier: "test-code-verifier",
            nonce: "test-nonce",
            createdAt: 112233445
        });

        jest.spyOn(KeycloakClient, "exchangeAuthorizationCode").mockResolvedValue({
            access_token: "mock-access-token",
            token_type: "bearer",
            claims: () => undefined
        } as unknown as Awaited<
            ReturnType<typeof KeycloakClient.exchangeAuthorizationCode>
        >);

        await expect(
            authService.handleKeycloakCallback(callbackURL)
        ).rejects.toThrow("Keycloak did not return an ID token")
    });

    it("throws when sub is missing", async() => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&code=test-code"
        );

        authRepository.consumeKeycloak.mockResolvedValue({
            codeVerifier: "test-code-verifier",
            nonce: "test-nonce",
            createdAt: 112233445
        });

        jest.spyOn(KeycloakClient, "exchangeAuthorizationCode").mockResolvedValue({
            access_token: "mock-access-token",
            token_type: "bearer",
            claims: () => ({
                iss: "http://localhost:8080/realms/zhantila",
                aud: "zhantila-api",
                iat: Math.floor(Date.now() / 1000),
                exp: Math.floor(Date.now() / 1000) + 3600,
                sub: undefined,
                email: "test@example.com",
                email_verified: true,
                given_name: "John",
                family_name: "Doe",
                name: "John Doe",
            }),
        } as unknown as Awaited<
            ReturnType<typeof KeycloakClient.exchangeAuthorizationCode>
        >);

        await expect(
            authService.handleKeycloakCallback(callbackURL)
        ).rejects.toThrow("Keycloak did not return a subject claim");
    });

    it("throws when email is missing", async() => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&code=test-code"
        );

        authRepository.consumeKeycloak.mockResolvedValue({
            codeVerifier: "test-code-verifier",
            nonce: "test-nonce",
            createdAt: 112233445
        });

        jest.spyOn(KeycloakClient, "exchangeAuthorizationCode").mockResolvedValue({
            access_token: "mock-access-token",
            token_type: "bearer",
            claims: () => ({
                iss: "http://localhost:8080/realms/zhantila",
                aud: "zhantila-api",
                iat: Math.floor(Date.now() / 1000),
                exp: Math.floor(Date.now() / 1000) + 3600,
                sub: "test-suject",
                email: undefined,
                email_verified: true,
                given_name: "John",
                family_name: "Doe",
                name: "John Doe",
            }),
        } as unknown as Awaited<
            ReturnType<typeof KeycloakClient.exchangeAuthorizationCode>
        >);

        await expect(
            authService.handleKeycloakCallback(callbackURL)
        ).rejects.toThrow("Keycloak did not return an email claim");

    });

    it("should return the correct identity when keycloak provides valid claims", async () => {
        const callbackURL = new URL(
            "http://localhost:5000/auth/callback?state=test-state&code=test-code"
        );

        const expectedResult: KeycloakCallbackResult = {
            intent: "login",
            subject: "test-subject",
            email: "johndoe@gmail.com",
            emailVerified: true,
            firstName: "John",
            lastName: "Doe",
            displayName: "John Doe",
        };

        const repositoryResult = {
            codeVerifier: "test-code-verifier",
            nonce: "test-nonce",
            createdAt: 112233445
        }

        authRepository.consumeKeycloak.mockResolvedValue(repositoryResult);

        jest.spyOn(KeycloakClient, "exchangeAuthorizationCode").mockResolvedValue({
            access_token: "mock-access-token",
            token_type: "bearer",
            claims: () => ({
                iss: "http://localhost:8080/realms/zhantila",
                aud: "zhantila-api",
                iat: Math.floor(Date.now() / 1000),
                exp: Math.floor(Date.now() / 1000) + 3600,
                sub: "test-subject",
                email: "johndoe@gmail.com",
                email_verified: true,
                given_name: "John",
                family_name: "Doe",
                name: "John Doe",
            }),
        } as unknown as Awaited<
            ReturnType<typeof KeycloakClient.exchangeAuthorizationCode>
        >);

        const result = await authService.handleKeycloakCallback(callbackURL);

        expect(authRepository.consumeKeycloak).toHaveBeenCalledWith('test-state');
        expect(KeycloakClient.exchangeAuthorizationCode).toHaveBeenCalledWith(
                callbackURL, 
                repositoryResult.codeVerifier, 
                "test-state",
                repositoryResult.nonce,
            );
        expect(result).toEqual(expectedResult);
    });

    it("throws when repository returns no user", async () => {
        const mockIdentity: KeycloakIdentity = {
            subject: "test-keycloak-subject-123",
            email: "johndoe@gmail.com",
            emailVerified: true,
            firstName: "John",
            lastName: "Doe",
            displayName: "John Doe",
        };

        userRepository.findByKeycloakSubject.mockResolvedValue(null);

        await expect(
            authService.handleLogin(mockIdentity)
        ).rejects.toThrow("No Zhantila account was found for this identity. Please register.");
        
        expect(userRepository.findByKeycloakSubject).toHaveBeenCalledWith(mockIdentity.subject);
    });

    it("should create user's session and return user creation success data", async() => {
        const minimalIdentity: KeycloakIdentity = {
            subject: "test-keycloak-subject-123",
            email: "johndoe@gmail.com",
            emailVerified: false,
        };

        const mockUser = {
            id: "user-123",
            email: "johndoe@gmail.com",
            firstName: "John",
            lastName: "Doe",
            keycloakSubject: "test-keycloak-subject-123",
        } as unknown as Users;

        const mockPermissions = ["create", "get", "update", "delete"];
        const mockSessionId = "test-session-id";

        userRepository.findByKeycloakSubject.mockResolvedValue(mockUser);
        userRepository.getUserPermissions.mockResolvedValue(mockPermissions);
        authRepository.storeSession.mockResolvedValue(undefined);

        const result = await authService.handleLogin(minimalIdentity);

        expect(result.user).toEqual(mockUser);
        expect(result.sessionId).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );

        expect(userRepository.getUserPermissions).toHaveBeenCalledWith(mockUser.id);
        expect(authRepository.storeSession).toHaveBeenCalledWith(
            expect.objectContaining({
                sessionId: result.sessionId,
                userId: mockUser.id,
                permissions: mockPermissions,
            })
        );
    })

});



