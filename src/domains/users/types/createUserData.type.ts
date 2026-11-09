import { UsersCreationAttributes } from "../../../Infrastructure/postgres-sequelize/models/Users";



export type CreateUserData = UsersCreationAttributes & {
  id: string;
  refCode: string;
  deletedAt: null;
};