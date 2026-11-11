import { randomBytes, randomUUID } from "node:crypto";
import { UniqueConstraintError, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import {
  InvalidIdentityError,
  SessionCreationError,
  UserAlreadyExistsError,
} from "../errors/user.errors";
import type { KeycloakIdentity } from "../identity-provider/keycloak/keycloak-identity";
import type { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { CreateUserRepository } from "../repositories/createUser.repository";
import { UserRepository } from "../repositories/user.repository";

const REF_CODE_LENGTH = 10;
const REF_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_REF_CODE_ATTEMPTS = 3;

export interface CreateUserInput extends KeycloakIdentity {
  locationId: string;
}

export interface CreateUserResult {
  user: Users;
  sessionId: string;
}

export class CreateUserService {
  constructor(
    private readonly createUserRepository: CreateUserRepository,
    private readonly userRepository: UserRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async createUser(
    input: CreateUserInput,
    transaction?: Transaction,
  ): Promise<CreateUserResult> {
    this.validateIdentity(input);

    if (transaction) {
      try {
        return await this.createUserWithTransaction(
          input,
          transaction,
          false,
        );
      } catch (error) {
        if (error instanceof UniqueConstraintError) {
          throw new UserAlreadyExistsError();
        }

        throw error;
      }
    }

    for (let attempt = 1; attempt <= MAX_REF_CODE_ATTEMPTS; attempt++) {
      const ownedTransaction = await this.sequelize.transaction();

      try {
        return await this.createUserWithTransaction(
          input,
          ownedTransaction,
          true,
        );
      } catch (error) {
        if (!(error instanceof UniqueConstraintError)) {
          throw error;
        }

        if (
          this.isRefCodeConflict(error) &&
          attempt < MAX_REF_CODE_ATTEMPTS
        ) {
          continue;
        }

        throw new UserAlreadyExistsError();
      }
    }

    throw new ApplicationError(
      "Unable to generate a unique reference code. Please try again.",
      {
        statusCode: 500,
        code: "REF_CODE_GENERATION_FAILED",
      },
    );
  }

  private async createUserWithTransaction(
    input: CreateUserInput,
    transaction: Transaction,
    ownsTransaction: boolean,
  ): Promise<CreateUserResult> {
    let transactionCommitted = false;

    try {
      const { user, permissions } =
        await this.createUserInTransaction(input, transaction);

      if (ownsTransaction) {
        await transaction.commit();
        transactionCommitted = true;
      }

      const sessionId = randomUUID();

      try {
        await this.createUserRepository.storeSession({
          sessionId,
          userId: user.id,
          permissions,
          createdAt: Date.now(),
        });
      } catch (error) {
        throw new SessionCreationError(error);
      }

      return { user, sessionId };
    } catch (error) {
      if (ownsTransaction && !transactionCommitted) {
        await transaction.rollback();
      }

      throw error;
    }
  }

  private async createUserInTransaction(
    input: CreateUserInput,
    transaction: Transaction,
  ): Promise<{ user: Users; permissions: string[] }> {
    const existing = await this.userRepository.findByKeycloakSubject(
      input.subject,
      transaction,
    );

    if (existing) {
      throw new UserAlreadyExistsError();
    }

    const userId = randomUUID();
    const refCode = await this.generateUniqueRefCode(transaction);

    const user = await this.createUserRepository.createUser(
      {
        id: userId,
        keycloakSubject: input.subject,
        email: input.email,
        displayName: this.buildDisplayName(input),
        refCode,
        locationId: input.locationId,
        deletedAt: null,
      },
      transaction,
    );

    const customerRoleId =
      await this.createUserRepository.findCustomerRoleId(transaction);

    await this.createUserRepository.createUserRole(
      user.id,
      customerRoleId,
      transaction,
    );

    const permissions = await this.userRepository.getUserPermissions(
      user.id,
      transaction,
    );

    return { user, permissions };
  }

  private async generateUniqueRefCode(
    transaction: Transaction,
  ): Promise<string> {
    for (let attempt = 1; attempt <= MAX_REF_CODE_ATTEMPTS; attempt++) {
      const refCode = this.generateRefCode();
      const exists = await this.createUserRepository.refCodeExists(
        refCode,
        transaction,
      );

      if (!exists) {
        return refCode;
      }
    }

    throw new ApplicationError(
      "Unable to generate a unique reference code. Please try again.",
      {
        statusCode: 500,
        code: "REF_CODE_GENERATION_FAILED",
      },
    );
  }

  private generateRefCode(): string {
    const bytes = randomBytes(REF_CODE_LENGTH);
    let refCode = "";

    for (let index = 0; index < REF_CODE_LENGTH; index++) {
      refCode += REF_CODE_ALPHABET[bytes[index] % REF_CODE_ALPHABET.length];
    }

    return refCode;
  }

  private buildDisplayName(identity: KeycloakIdentity): string {
    const fullName = [identity.firstName, identity.lastName]
      .filter((part): part is string => Boolean(part && part.trim()))
      .map((part) => part.trim())
      .join(" ");

    return (
      fullName ||
      identity.displayName?.trim() ||
      identity.email
    );
  }

  private validateIdentity(identity: KeycloakIdentity): void {
    if (!identity.subject) {
      throw new InvalidIdentityError(
        "Keycloak did not provide a subject claim",
      );
    }

    if (!identity.email) {
      throw new InvalidIdentityError(
        "Keycloak did not provide an email claim",
      );
    }
  }

  private isRefCodeConflict(error: UniqueConstraintError): boolean {
    return Object.keys(error.fields ?? {}).some(
      (field) => field === "ref_code" || field === "refCode",
    );
  }
}
