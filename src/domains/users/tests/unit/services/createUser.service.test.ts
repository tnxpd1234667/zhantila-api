import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { UniqueConstraintError, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import {
  CreateUserService,
  type CreateUserInput,
} from "../../../services/createUser.service";
import { CreateUserRepository } from "../../../repositories/createUser.repository";
import { UserRepository } from "../../../repositories/user.repository";
import {
  CustomerRoleNotFoundError,
  InvalidIdentityError,
  SessionCreationError,
  UserAlreadyExistsError,
} from "../../../errors/user.errors";
import { ApplicationError } from "../../../../../cross-cutting/error_handling/application-error";
import {
  PlatformUserRoles,
  Users,
} from "../../../../../Infrastructure/postgres-sequelize/models";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REF_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{10}$/;
const USER_ALREADY_EXISTS_MESSAGE =
  "A user with this identity already exists. Please log in instead.";
const REF_CODE_GENERATION_MESSAGE =
  "Unable to generate a unique reference code. Please try again.";
const CUSTOMER_ROLE_NOT_FOUND_MESSAGE =
  "The customer platform role is not configured.";
const SESSION_CREATION_MESSAGE =
  "Your account was created, but a session could not be created. Please log in.";

function buildInput(overrides: Partial<CreateUserInput> = {}): CreateUserInput {
  return {
    subject: "test-keycloak-subject",
    email: "johndoe@gmail.com",
    emailVerified: true,
    firstName: "John",
    lastName: "Doe",
    displayName: "John Doe",
    locationId: "test-location-id",
    ...overrides,
  };
}

function buildUser(): Users {
  return {
    id: "user-123",
    keycloakSubject: "test-keycloak-subject",
    email: "johndoe@gmail.com",
    displayName: "John Doe",
    refCode: "ABCDEFGHJK",
    locationId: "test-location-id",
    deletedAt: null,
  } as unknown as Users;
}

function refCodeConflict(): UniqueConstraintError {
  return new UniqueConstraintError({
    fields: { ref_code: "ABCDEFGHJK" },
  });
}

function nonRefCodeConflict(): UniqueConstraintError {
  return new UniqueConstraintError({
    fields: { email: "johndoe@gmail.com" },
  });
}

describe("CreateUserService", () => {
  let createUserService: CreateUserService;

  let createUserRepository: jest.Mocked<CreateUserRepository>;
  let userRepository: jest.Mocked<UserRepository>;
  let sequelize: { transaction: jest.MockedFunction<() => Promise<Transaction>> };
  let transaction: Transaction;
  let commitMock: jest.MockedFunction<() => Promise<void>>;
  let rollbackMock: jest.MockedFunction<() => Promise<void>>;

  beforeEach(() => {
    commitMock = jest.fn<() => Promise<void>>();
    commitMock.mockResolvedValue(undefined);

    rollbackMock = jest.fn<() => Promise<void>>();
    rollbackMock.mockResolvedValue(undefined);

    transaction = {
      commit: commitMock,
      rollback: rollbackMock,
    } as unknown as Transaction;

    const transactionMock = jest.fn<() => Promise<Transaction>>();
    transactionMock.mockResolvedValue(transaction);

    sequelize = {
      transaction: transactionMock,
    };

    createUserRepository = {
      refCodeExists: jest.fn(),
      createUser: jest.fn(),
      findCustomerRoleId: jest.fn(),
      createUserRole: jest.fn(),
      storeSession: jest.fn(),
    } as unknown as jest.Mocked<CreateUserRepository>;

    userRepository = {
      findByKeycloakSubject: jest.fn(),
      getUserPermissions: jest.fn(),
    } as unknown as jest.Mocked<UserRepository>;

    createUserService = new CreateUserService(
      createUserRepository,
      userRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("throws InvalidIdentityError when the identity has no subject", async () => {
    const promise = createUserService.createUser(buildInput({ subject: "" }));

    await expect(promise).rejects.toBeInstanceOf(InvalidIdentityError);
    await expect(promise).rejects.toThrow(
      "Keycloak did not provide a subject claim",
    );

    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(userRepository.findByKeycloakSubject).not.toHaveBeenCalled();
    expect(createUserRepository.refCodeExists).not.toHaveBeenCalled();
    expect(createUserRepository.createUser).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws InvalidIdentityError when the identity has no email", async () => {
    const promise = createUserService.createUser(buildInput({ email: "" }));

    await expect(promise).rejects.toBeInstanceOf(InvalidIdentityError);
    await expect(promise).rejects.toThrow(
      "Keycloak did not provide an email claim",
    );

    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(userRepository.findByKeycloakSubject).not.toHaveBeenCalled();
    expect(createUserRepository.refCodeExists).not.toHaveBeenCalled();
    expect(createUserRepository.createUser).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws UserAlreadyExistsError when a non-reference-code UniqueConstraintError is thrown", async () => {
    const input = buildInput();

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockRejectedValue(nonRefCodeConflict());

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(UserAlreadyExistsError);
    await expect(promise).rejects.toThrow(USER_ALREADY_EXISTS_MESSAGE);

    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(userRepository.findByKeycloakSubject).toHaveBeenCalledWith(
        input.subject,
        transaction
    );
    expect(createUserRepository.createUser).toHaveBeenCalledTimes(1);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
    expect(createUserRepository.findCustomerRoleId).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("retries when a reference-code UniqueConstraintError occurs and attempts remain", async () => {
    const input = buildInput();
    const user = buildUser();
    const permissions = ["user.read", "user.update"];
    const customerRoleId = "role-customer";

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser
      .mockRejectedValueOnce(refCodeConflict())
      .mockResolvedValueOnce(user);
    createUserRepository.findCustomerRoleId.mockResolvedValue(customerRoleId);
    createUserRepository.createUserRole.mockResolvedValue(
      {} as PlatformUserRoles,
    );
    userRepository.getUserPermissions.mockResolvedValue(permissions);
    createUserRepository.storeSession.mockResolvedValue(undefined);

    const result = await createUserService.createUser(input);

    expect(result.user).toBe(user);
    expect(result.sessionId).toMatch(UUID_PATTERN);

    expect(sequelize.transaction).toHaveBeenCalledTimes(2);
    expect(createUserRepository.refCodeExists).toHaveBeenCalledTimes(2);
    expect(createUserRepository.createUser).toHaveBeenCalledTimes(2);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(createUserRepository.storeSession).toHaveBeenCalledTimes(1);
  });

  it("stops retrying and throws UserAlreadyExistsError after the maximum number of reference-code attempts", async () => {
    const input = buildInput();

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockRejectedValue(refCodeConflict());

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(UserAlreadyExistsError);
    await expect(promise).rejects.toThrow(USER_ALREADY_EXISTS_MESSAGE);

    expect(sequelize.transaction).toHaveBeenCalledTimes(3);
    expect(createUserRepository.refCodeExists).toHaveBeenCalledTimes(3);
    expect(createUserRepository.createUser).toHaveBeenCalledTimes(3);
    expect(rollbackMock).toHaveBeenCalledTimes(3);
    expect(commitMock).not.toHaveBeenCalled();
    expect(createUserRepository.findCustomerRoleId).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws UserAlreadyExistsError when the keycloak subject already exists", async () => {
    const input = buildInput();

    userRepository.findByKeycloakSubject.mockResolvedValue(buildUser());

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(UserAlreadyExistsError);
    await expect(promise).rejects.toThrow(USER_ALREADY_EXISTS_MESSAGE);

    expect(userRepository.findByKeycloakSubject).toHaveBeenCalledWith(
      input.subject,
      transaction,
    );
    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
    expect(createUserRepository.refCodeExists).not.toHaveBeenCalled();
    expect(createUserRepository.createUser).not.toHaveBeenCalled();
    expect(createUserRepository.findCustomerRoleId).not.toHaveBeenCalled();
    expect(userRepository.getUserPermissions).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws ApplicationError when unique reference code generation is exhausted", async () => {
    const input = buildInput();

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(true);

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(ApplicationError);
    await expect(promise).rejects.toMatchObject({
      message: REF_CODE_GENERATION_MESSAGE,
      code: "REF_CODE_GENERATION_FAILED",
      statusCode: 500,
    });

    expect(createUserRepository.refCodeExists).toHaveBeenCalledTimes(3);
    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
    expect(createUserRepository.createUser).not.toHaveBeenCalled();
    expect(createUserRepository.findCustomerRoleId).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws CustomerRoleNotFoundError when the customer role cannot be found", async () => {
    const input = buildInput();
    const user = buildUser();

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockResolvedValue(user);
    createUserRepository.findCustomerRoleId.mockRejectedValue(
      new CustomerRoleNotFoundError(),
    );

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(CustomerRoleNotFoundError);
    await expect(promise).rejects.toThrow(CUSTOMER_ROLE_NOT_FOUND_MESSAGE);

    expect(createUserRepository.findCustomerRoleId).toHaveBeenCalledWith(
      transaction,
    );
    expect(createUserRepository.createUserRole).not.toHaveBeenCalled();
    expect(userRepository.getUserPermissions).not.toHaveBeenCalled();
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });

  it("throws SessionCreationError when session creation fails", async () => {
    const input = buildInput();
    const user = buildUser();
    const permissions = ["user.read"];

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockResolvedValue(user);
    createUserRepository.findCustomerRoleId.mockResolvedValue("role-customer");
    createUserRepository.createUserRole.mockResolvedValue(
      {} as PlatformUserRoles,
    );
    userRepository.getUserPermissions.mockResolvedValue(permissions);
    createUserRepository.storeSession.mockRejectedValue(
      new Error("Redis unavailable"),
    );

    const promise = createUserService.createUser(input);

    await expect(promise).rejects.toBeInstanceOf(SessionCreationError);
    await expect(promise).rejects.toThrow(SESSION_CREATION_MESSAGE);

    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(rollbackMock).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).toHaveBeenCalledTimes(1);
  });

  it("returns the created user and session id after the transaction commits", async () => {
    const input = buildInput();
    const user = buildUser();
    const permissions = ["user.read", "user.update"];
    const customerRoleId = "role-customer";

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockResolvedValue(user);
    createUserRepository.findCustomerRoleId.mockResolvedValue(customerRoleId);
    createUserRepository.createUserRole.mockResolvedValue(
      {} as PlatformUserRoles,
    );
    userRepository.getUserPermissions.mockResolvedValue(permissions);
    createUserRepository.storeSession.mockResolvedValue(undefined);

    const result = await createUserService.createUser(input);

    const [generatedRefCode] = createUserRepository.refCodeExists.mock.calls[0];

    expect(result.user).toBe(user);
    expect(result.sessionId).toMatch(UUID_PATTERN);
    expect(generatedRefCode).toMatch(REF_CODE_PATTERN);

    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(userRepository.findByKeycloakSubject).toHaveBeenCalledWith(
      input.subject,
      transaction,
    );
    expect(createUserRepository.refCodeExists).toHaveBeenCalledWith(
      generatedRefCode,
      transaction,
    );
    expect(createUserRepository.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.stringMatching(UUID_PATTERN),
        keycloakSubject: input.subject,
        email: input.email,
        displayName: "John Doe",
        refCode: generatedRefCode,
        locationId: input.locationId,
        deletedAt: null,
      }),
      transaction,
    );
    expect(createUserRepository.findCustomerRoleId).toHaveBeenCalledWith(
      transaction,
    );
    expect(createUserRepository.createUserRole).toHaveBeenCalledWith(
      user.id,
      customerRoleId,
      transaction,
    );
    expect(userRepository.getUserPermissions).toHaveBeenCalledWith(
      user.id,
      transaction,
    );
    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(rollbackMock).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).toHaveBeenCalledWith({
      sessionId: result.sessionId,
      userId: user.id,
      permissions,
      createdAt: expect.any(Number),
    });
    expect(commitMock.mock.invocationCallOrder[0]).toBeLessThan(
      createUserRepository.storeSession.mock.invocationCallOrder[0],
    );
  });

  it("uses an externally supplied transaction without creating, committing, or rolling it back", async () => {
    const input = buildInput();
    const user = buildUser();
    const permissions = ["user.read"];
    const customerRoleId = "role-customer";
    const externalCommit = jest.fn<() => Promise<void>>();
    externalCommit.mockResolvedValue(undefined);
    const externalRollback = jest.fn<() => Promise<void>>();
    externalRollback.mockResolvedValue(undefined);
    const externalTransaction = {
      commit: externalCommit,
      rollback: externalRollback,
    } as unknown as Transaction;

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockResolvedValue(user);
    createUserRepository.findCustomerRoleId.mockResolvedValue(customerRoleId);
    createUserRepository.createUserRole.mockResolvedValue(
      {} as PlatformUserRoles,
    );
    userRepository.getUserPermissions.mockResolvedValue(permissions);
    createUserRepository.storeSession.mockResolvedValue(undefined);

    const result = await createUserService.createUser(
      input,
      externalTransaction,
    );

    const [generatedRefCode] = createUserRepository.refCodeExists.mock.calls[0];

    expect(result.user).toBe(user);
    expect(result.sessionId).toMatch(UUID_PATTERN);
    expect(generatedRefCode).toMatch(REF_CODE_PATTERN);
    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(userRepository.findByKeycloakSubject).toHaveBeenCalledWith(
      input.subject,
      externalTransaction,
    );
    expect(createUserRepository.refCodeExists).toHaveBeenCalledWith(
      generatedRefCode,
      externalTransaction,
    );
    expect(createUserRepository.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: input.subject,
        email: input.email,
      }),
      externalTransaction,
    );
    expect(createUserRepository.findCustomerRoleId).toHaveBeenCalledWith(
      externalTransaction,
    );
    expect(createUserRepository.createUserRole).toHaveBeenCalledWith(
      user.id,
      customerRoleId,
      externalTransaction,
    );
    expect(userRepository.getUserPermissions).toHaveBeenCalledWith(
      user.id,
      externalTransaction,
    );
    expect(createUserRepository.storeSession).toHaveBeenCalledTimes(1);
    expect(externalCommit).not.toHaveBeenCalled();
    expect(externalRollback).not.toHaveBeenCalled();
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("propagates an external transaction failure without rolling the transaction back", async () => {
    const input = buildInput();
    const databaseError = new Error("write failed");
    const externalCommit = jest.fn<() => Promise<void>>();
    const externalRollback = jest.fn<() => Promise<void>>();
    const externalTransaction = {
      commit: externalCommit,
      rollback: externalRollback,
    } as unknown as Transaction;

    userRepository.findByKeycloakSubject.mockResolvedValue(null);
    createUserRepository.refCodeExists.mockResolvedValue(false);
    createUserRepository.createUser.mockRejectedValue(databaseError);

    const promise = createUserService.createUser(input, externalTransaction);

    await expect(promise).rejects.toBe(databaseError);

    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(createUserRepository.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: input.subject,
        email: input.email,
      }),
      externalTransaction,
    );
    expect(externalCommit).not.toHaveBeenCalled();
    expect(externalRollback).not.toHaveBeenCalled();
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
    expect(createUserRepository.storeSession).not.toHaveBeenCalled();
  });
});
