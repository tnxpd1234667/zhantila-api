import express from "express";
import "reflect-metadata";
import cookieParser from "cookie-parser";
import httpLogger from "./cross-cutting/logging/application-logging/http-logger";
import { errorHandler } from "./cross-cutting/error_handling/error-handler";
import { AuthRepository } from "./domains/users/repositories/auth.repository";
import { CreateUserRepository } from "./domains/users/repositories/createUser.repository";
import { AuthController } from "./domains/users/controllers/auth.controller";
import { createAuthRoutes } from "./domains/users/routes/auth.route";
import redis from "./Infrastructure/redis-client/Connection";
import sequelize from "./Infrastructure/postgres-sequelize/Connection";
import { AuthService } from "./domains/users/services/auth.service";
import { CreateUserService } from "./domains/users/services/createUser.service";
import { UserRepositoryImpl } from "./domains/users/repositories/user.repository.impl";
import { AuthMiddleware } from "./cross-cutting/authentication/middleware/authenticate";
import { SessionService } from "./cross-cutting/authentication/service/session.service";
import { SessionRepository } from "./cross-cutting/authentication/repository/session.repository";
import { GetPermissionRepository } from "./cross-cutting/authorization/repository/getPermission.repository";
import { GetPermissionService } from "./cross-cutting/authorization/service/getPermission.service";
import { GetUsersRepository } from "./domains/users/repositories/getUsers.repository";
import { GetUsersService } from "./domains/users/services/getUsers.service";
import { GetUsersController } from "./domains/users/controllers/getUsers.controller";
import { createGetUsersRoutes } from "./domains/users/routes/getUsers.route";
import { UserUpdateRepository } from "./domains/users/repositories/updateUsers.repository";
import { UpdateUsersService } from "./domains/users/services/updateUsers.service";
import { UpdateUserController } from "./domains/users/controllers/updateUsers.controller";
import { createUpdateUsersRoutes } from "./domains/users/routes/updateUsers.route";
import { DeleteUserRepository } from "./domains/users/repositories/deleteUser.repository";
import { DeleteUserService } from "./domains/users/services/deleteUser.service";
import { DeleteUserController } from "./domains/users/controllers/deleteUser.controller";
import { createDeleteUserRoutes } from "./domains/users/routes/deleteUser.route";
import { CreateShopsRepository } from "./domains/shops/repositories/createShops.repository";
import { CreateShopsService } from "./domains/shops/services/createShops.service";
import { CreateShopsController } from "./domains/shops/controllers/createShops.controller";
import { createShopsRoutes } from "./domains/shops/routes/createShops.route";


declare module "express-serve-static-core" {
  interface Request {
    user?: {
      userId: string;
      id?: string;
      createdAt: string
    };
    session?: {
      id: string;
      last_active?: Date;
    };
  }
}


const app = express();
app.use(httpLogger);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const authRepository = new AuthRepository(redis);
const userRepository = new UserRepositoryImpl(sequelize);
const createUserRepository = new CreateUserRepository(redis, sequelize);
const createUserService = new CreateUserService(
  createUserRepository,
  userRepository,
  sequelize,
);
const authService = new AuthService(authRepository, userRepository);
const authController = new AuthController(authService, createUserService);

const sessionRepository = new SessionRepository(redis);
const sessionService = new SessionService(sessionRepository);
const authenticate = new AuthMiddleware(sessionService);

const getPermissionRepository = new GetPermissionRepository(redis);
const getPermissionService = new GetPermissionService(getPermissionRepository);
const getUsersRepository = new GetUsersRepository(sequelize);
const getUsersService = new GetUsersService(
  getUsersRepository,
  getPermissionService,
);
const getUsersController = new GetUsersController(getUsersService);
const userUpdateRepository = new UserUpdateRepository();
const updateUsersService = new UpdateUsersService(
  getUsersService,
  userUpdateRepository,
  userRepository,
  getPermissionService,
  sequelize,
);
const updateUserController = new UpdateUserController(updateUsersService);

const deleteUserRepository = new DeleteUserRepository();
const deleteUserService = new DeleteUserService(
  userRepository,
  deleteUserRepository,
  getPermissionService,
  sequelize,
);
const deleteUserController = new DeleteUserController(deleteUserService);

const createShopsRepository = new CreateShopsRepository();
const createShopsService = new CreateShopsService(
  createShopsRepository,
  getPermissionService,
  getUsersService,
  sequelize,
);
const createShopsController = new CreateShopsController(createShopsService);

app.use("/auth", createAuthRoutes(authController));
app.use(
  "/api/v1/users",
  authenticate.authenticate,
  createGetUsersRoutes(getUsersController),
);
app.use(
  "/api/v1/users",
  authenticate.authenticate,
  createUpdateUsersRoutes(updateUserController),
);
app.use(
  "/api/v1/users",
  authenticate.authenticate,
  createDeleteUserRoutes(deleteUserController),
);
app.use(
  "/api/v1/shops",
  authenticate.authenticate,
  createShopsRoutes(createShopsController),
);


// Public test route
app.get("/api/v1/public/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Zhantila API is running successfully.",
    data: {
      status: "healthy",
    },
  });
});

//authenticate test route
app.get("/api/v1/public/auth/test", authenticate.authenticate, (req, res) => {
  const userId = req.user;
  res.status(200).json({
    status: !!userId,
    message: userId ? "User authenticated successfully" : "Unauthorized user",
    data: req.user ? req.user : null
  })
});

app.use(errorHandler);

export default app;
