import { Transaction } from "sequelize";
import { Users } from "../../../Infrastructure/postgres-sequelize/models";


export interface UserRepository {
    findByKeycloakSubject(
        keycloakSubject: string,
        transaction?: Transaction,
      ): Promise<Users | null>;

    getUserPermissions(
        userId: string,
        transaction?: Transaction,
    ): Promise<string[]>;
}