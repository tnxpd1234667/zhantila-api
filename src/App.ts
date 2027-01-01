import express from "express";
import "reflect-metadata";
import { readFileSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import httpLogger from "./cross-cutting/logging/application-logging/http-logger";
import logger from "./cross-cutting/logging/application-logging/logger";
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
import { CreateCategoriesRepository } from "./domains/categories/repositories/createCategories.repository";
import { CreateCategoriesService } from "./domains/categories/services/createCategories.service";
import { CreateCategoriesController } from "./domains/categories/controllers/createCategories.controller";
import { createCreateCategoriesRoutes } from "./domains/categories/routes/createCategories.route";
import { UpdateCategoriesRepository } from "./domains/categories/repositories/updateCategories.repository";
import { UpdateCategoriesService } from "./domains/categories/services/updateCategories.service";
import { UpdateCategoriesController } from "./domains/categories/controllers/updateCategories.controller";
import { createUpdateCategoriesRoutes } from "./domains/categories/routes/updateCategories.route";
import { GetCategoriesRepository } from "./domains/categories/repositories/getCategories.repository";
import { GetCategoriesService } from "./domains/categories/services/getCategories.service";
import { GetCategoriesController } from "./domains/categories/controllers/getCategories.controller";
import { createGetCategoriesRoutes } from "./domains/categories/routes/getCategories.route";
import { DeleteCategoriesRepository } from "./domains/categories/repositories/deleteCategories.repository";
import { DeleteCategoriesService } from "./domains/categories/services/deleteCategories.service";
import { DeleteCategoriesController } from "./domains/categories/controllers/deleteCategories.controller";
import { createDeleteCategoriesRoutes } from "./domains/categories/routes/deleteCategories.route";
import { GetShopsRepository } from "./domains/shops/repositories/getShops.repository";
import { GetShopsService } from "./domains/shops/services/getShops.service";
import { GetShopsController } from "./domains/shops/controllers/getShops.controller";
import { createGetShopsRoutes } from "./domains/shops/routes/getShops.route";
import { UpdateShopsRepository } from "./domains/shops/repositories/updateShops.repository";
import { UpdateShopsService } from "./domains/shops/services/updateShops.service";
import { UpdateShopsController } from "./domains/shops/controllers/updateShop.controller";
import { createUpdateShopsRoutes } from "./domains/shops/routes/updateShops.route";
import { DeleteShopsRepository } from "./domains/shops/repositories/deleteShops.repository";
import { DeleteShopsService } from "./domains/shops/services/deleteShops.service";
import { DeleteShopsController } from "./domains/shops/controllers/deleteShops.controller";
import { createDeleteShopsRoutes } from "./domains/shops/routes/deleteShops.route";
import { FollowShopsRepository } from "./domains/shops/shop-follows/repositories/followShops.repository";
import { FollowShopsService } from "./domains/shops/shop-follows/services/followShops.service";
import { FollowShopsController } from "./domains/shops/shop-follows/controllers/followShops.controller";
import { createFollowShopRoutes } from "./domains/shops/shop-follows/routers/followShop.router";
import { GetShopFollowsRepository } from "./domains/shops/shop-follows/repositories/getShopFollows.repository";
import { GetShopFollowingsService } from "./domains/shops/shop-follows/services/getShopFollowings.service";
import { GetShopFollowsController } from "./domains/shops/shop-follows/controllers/getShopFollows.controller";
import { createGetShopFollowsRoutes } from "./domains/shops/shop-follows/routers/getShopFollows.router";
import { DeleteShopFollowsRepository } from "./domains/shops/shop-follows/repositories/deleteShopFollows.repository";
import { DeleteShopFollowsService } from "./domains/shops/shop-follows/services/deleteShopFollows.service";
import { DeleteShopFollowsController } from "./domains/shops/shop-follows/controllers/deleteShopFollows.controller";
import { createDeleteShopFollowsRoutes } from "./domains/shops/shop-follows/routers/deleteShopFollows.router";
import { GetLocationsRepository } from "./domains/locations/repositories/getLocations.repository";
import { GetLocationsService } from "./domains/locations/services/getLocations.service";
import { GetLocationsController } from "./domains/locations/controllers/getLocations.controller";
import { LocationSearchController } from "./domains/locations/controllers/locationSearch.controller";
import {
  GeoapifyLocationProvider,
  UnconfiguredLocationProvider,
} from "./domains/locations/provider/geoapifyLocationProvider";
import { createGetLocationsRoutes } from "./domains/locations/routes/getLocations.route";
import { createLocationSearchRoutes } from "./domains/locations/routes/locationSearch.route";
import { CreateLocationsRepository } from "./domains/locations/repositories/createLocations.repository";
import { CreateLocationsService } from "./domains/locations/services/createLocations.service";
import { CreateLocationsController } from "./domains/locations/controllers/createLocations.controller";
import { createCreateLocationsRoutes } from "./domains/locations/routes/createLocations.route";
import { UpdateLocationsRepository } from "./domains/locations/repositories/updateLocations.repository";
import { UpdateLocationsService } from "./domains/locations/services/updateLocations.service";
import { UpdateLocationsController } from "./domains/locations/controllers/updateLocations.controller";
import { createUpdateLocationsRoutes } from "./domains/locations/routes/updateLocations.route";
import { DeleteLocationsRepository } from "./domains/locations/repositories/deleteLocations.repository";
import { DeleteLocationsService } from "./domains/locations/services/deleteLocations.service";
import { DeleteLocationsController } from "./domains/locations/controllers/deleteLocations.controller";
import { createDeleteLocationsRoutes } from "./domains/locations/routes/deleteLocations.route";
import { CreateLocationRequestsRepository } from "./domains/location-requests/repositories/createLocationRequests.repository";
import { DeleteLocationRequestsRepository } from "./domains/location-requests/repositories/deleteLocationRequests.repository";
import { GetLocationRequestsRepository } from "./domains/location-requests/repositories/getLocationRequests.repository";
import { UpdateLocationRequestsRepository } from "./domains/location-requests/repositories/updateLocationRequests.repository";
import { CreateLocationRequestsService } from "./domains/location-requests/services/createLocationRequests.service";
import { DeleteLocationRequestsService } from "./domains/location-requests/services/deleteLocationRequests.service";
import { GetLocationRequestsService } from "./domains/location-requests/services/getLocationRequests.service";
import { UpdateLocationRequestsService } from "./domains/location-requests/services/updateLocationRequests.service";
import { CreateLocationRequestsController } from "./domains/location-requests/controllers/createLocationRequests.controller";
import { DeleteLocationRequestsController } from "./domains/location-requests/controllers/deleteLocationRequests.controller";
import { GetLocationRequestsController } from "./domains/location-requests/controllers/getLocationRequests.controller";
import { UpdateLocationRequestsController } from "./domains/location-requests/controllers/updateLocationRequests.controller";
import { createLocationRequestsRoutes } from "./domains/location-requests/routes";
import { DeleteListingImagesRepository } from "./domains/listings/listing-images/repositories/deleteListingImages.repository";
import { ExistsListingImagesRepository } from "./domains/listings/listing-images/repositories/existsListingImages.repository";
import { GetListingImagesRepository } from "./domains/listings/listing-images/repositories/getListingImages.repository";
import { UploadListingImagesRepository } from "./domains/listings/listing-images/repositories/uploadListingImages.repository";
import { ListingImagesService } from "./domains/listings/listing-images/services/listingImages.service";
import { ListingsController } from "./domains/listings/controllers/listings.controller";
import { ListingsRepository } from "./domains/listings/repositories/listings.repository";
import { createListingsRoutes } from "./domains/listings/routes/listings.route";
import { ListingsService } from "./domains/listings/services/listings.service";
import { OrdersController } from "./domains/orders/controllers/orders.controller";
import { ChapaPaymentProvider } from "./domains/orders/provider/chapaPaymentProvider";
import { UnconfiguredPaymentProvider } from "./domains/orders/provider/paymentProvider.types";
import { OrdersRepository } from "./domains/orders/repositories/orders.repository";
import { createOrdersRoutes } from "./domains/orders/routes/orders.route";
import { OrdersService } from "./domains/orders/services/orders.service";
import { LogisticsController } from "./domains/logistics/controllers/logistics.controller";
import { createLogisticsRoutes } from "./domains/logistics/routes/logistics.route";
import { LogisticsService } from "./domains/logistics/services/logistics.service";
import {
  GeoapifyRoutingProvider,
  UnconfiguredRoutingProvider,
} from "./domains/logistics/provider/roadRoutingProvider";
import { ResellerController } from "./domains/reseller/controllers/reseller.controller";
import { createResellerRoutes } from "./domains/reseller/routes/reseller.route";
import { ResellerService } from "./domains/reseller/services/reseller.service";
import { createInteractionsRoutes } from "./domains/interactions/routes/interactions.route";
import { RecommendationBufferService } from "./domains/recommendations/cache/recommendationBuffer.service";
import { RecommendationsController } from "./domains/recommendations/controllers/recommendations.controller";
import { UnconfiguredRecommendationProvider } from "./domains/recommendations/provider/unconfiguredRecommendationProvider";
import { createRecommendationsRoutes } from "./domains/recommendations/routes/recommendations.route";
import { RecommendationsService } from "./domains/recommendations/services/recommendations.service";
import type { ObjectStorage } from "./Infrastructure/object-storage/ObjectStorage";
import { UnconfiguredObjectStorage } from "./Infrastructure/object-storage/UnconfiguredObjectStorage";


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

const getShopsRepository = new GetShopsRepository();
const getShopsService = new GetShopsService(
  getShopsRepository,
  getPermissionService,
  getUsersService,
);
const getShopsController = new GetShopsController(getShopsService);

const getCategoriesRepository = new GetCategoriesRepository();
const getCategoriesService = new GetCategoriesService(
  getCategoriesRepository,
  getPermissionService,
  getShopsService,
);
const getCategoriesController = new GetCategoriesController(
  getCategoriesService,
);

const createCategoriesRepository = new CreateCategoriesRepository();
const createCategoriesService = new CreateCategoriesService(
  getPermissionService,
  getShopsService,
  createCategoriesRepository,
  sequelize,
);
const createCategoriesController = new CreateCategoriesController(
  createCategoriesService,
);

const updateCategoriesRepository = new UpdateCategoriesRepository();
const updateCategoriesService = new UpdateCategoriesService(
  getPermissionService,
  getCategoriesService,
  getShopsService,
  updateCategoriesRepository,
  sequelize,
);
const updateCategoriesController = new UpdateCategoriesController(
  updateCategoriesService,
);

const deleteCategoriesRepository = new DeleteCategoriesRepository();
const deleteCategoriesService = new DeleteCategoriesService(
  getPermissionService,
  getCategoriesService,
  getShopsService,
  deleteCategoriesRepository,
  sequelize,
);
const deleteCategoriesController = new DeleteCategoriesController(
  deleteCategoriesService,
);

const updateShopsRepository = new UpdateShopsRepository();
const updateShopsService = new UpdateShopsService(
  getPermissionService,
  getShopsService,
  updateShopsRepository,
  sequelize,
);
const updateShopsController = new UpdateShopsController(updateShopsService);

const deleteShopsRepository = new DeleteShopsRepository();
const deleteShopsService = new DeleteShopsService(
  getPermissionService,
  getShopsService,
  deleteShopsRepository,
  sequelize,
);
const deleteShopsController = new DeleteShopsController(deleteShopsService);

const followShopsRepository = new FollowShopsRepository();
const followShopsService = new FollowShopsService(
  followShopsRepository,
  sequelize,
);
const followShopsController = new FollowShopsController(followShopsService);

const getShopFollowsRepository = new GetShopFollowsRepository();
const getShopFollowingsService = new GetShopFollowingsService(
  getShopsService,
  getUsersService,
  getPermissionService,
  getShopFollowsRepository,
);
const getShopFollowsController = new GetShopFollowsController(
  getShopFollowingsService,
);

const deleteShopFollowsRepository = new DeleteShopFollowsRepository();
const deleteShopFollowsService = new DeleteShopFollowsService(
  getPermissionService,
  getShopFollowingsService,
  deleteShopFollowsRepository,
  sequelize,
);
const deleteShopFollowsController = new DeleteShopFollowsController(
  deleteShopFollowsService,
);

const getLocationsRepository = new GetLocationsRepository(sequelize);
const getLocationsService = new GetLocationsService(getLocationsRepository);
const getLocationsController = new GetLocationsController(getLocationsService);

const createLocationsRepository = new CreateLocationsRepository();
const createLocationsService = new CreateLocationsService(
  getPermissionService,
  getLocationsService,
  createLocationsRepository,
  sequelize,
);
const createLocationsController = new CreateLocationsController(
  createLocationsService,
);

const updateLocationsRepository = new UpdateLocationsRepository();
const updateLocationsService = new UpdateLocationsService(
  getPermissionService,
  getLocationsService,
  updateLocationsRepository,
  sequelize,
);
const updateLocationsController = new UpdateLocationsController(
  updateLocationsService,
);

const deleteLocationsRepository = new DeleteLocationsRepository();
const deleteLocationsService = new DeleteLocationsService(
  getPermissionService,
  deleteLocationsRepository,
  sequelize,
);
const deleteLocationsController = new DeleteLocationsController(
  deleteLocationsService,
);

const createLocationRequestsRepository =
  new CreateLocationRequestsRepository();
const deleteLocationRequestsRepository =
  new DeleteLocationRequestsRepository();
const getLocationRequestsRepository = new GetLocationRequestsRepository();
const updateLocationRequestsRepository =
  new UpdateLocationRequestsRepository();

const createLocationRequestsService = new CreateLocationRequestsService(
  getPermissionService,
  getLocationsService,
  createLocationRequestsRepository,
  sequelize,
);
const getLocationRequestsService = new GetLocationRequestsService(
  getPermissionService,
  getLocationsService,
  getUsersService,
  getLocationRequestsRepository,
);
const updateLocationRequestsService = new UpdateLocationRequestsService(
  getPermissionService,
  getLocationsService,
  getLocationRequestsRepository,
  updateLocationRequestsRepository,
  sequelize,
);
const deleteLocationRequestsService = new DeleteLocationRequestsService(
  getPermissionService,
  getLocationRequestsService,
  deleteLocationRequestsRepository,
  sequelize,
);

const createLocationRequestsController =
  new CreateLocationRequestsController(createLocationRequestsService);
const getLocationRequestsController = new GetLocationRequestsController(
  getLocationRequestsService,
);
const updateLocationRequestsController =
  new UpdateLocationRequestsController(updateLocationRequestsService);
const deleteLocationRequestsController =
  new DeleteLocationRequestsController(deleteLocationRequestsService);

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
  createGetShopsRoutes(getShopsController, authenticate.authenticate),
);
app.use(
  "/api/v1/shops",
  authenticate.authenticate,
  createShopsRoutes(createShopsController),
);
app.use(
  "/api/v1/shops",
  createUpdateShopsRoutes(updateShopsController, authenticate.authenticate),
);
app.use(
  "/api/v1/shops",
  createDeleteShopsRoutes(deleteShopsController, authenticate.authenticate),
);
app.use(
  "/api/v1/shops/follows",
  createFollowShopRoutes(followShopsController, authenticate.authenticate),
);
app.use(
  "/api/v1/categories",
  createCreateCategoriesRoutes(
    createCategoriesController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/categories",
  createGetCategoriesRoutes(getCategoriesController, authenticate.authenticate),
);
app.use(
  "/api/v1/categories",
  createUpdateCategoriesRoutes(
    updateCategoriesController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/categories",
  createDeleteCategoriesRoutes(
    deleteCategoriesController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/shops/follows",
  createGetShopFollowsRoutes(
    getShopFollowsController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/shops/follows",
  createDeleteShopFollowsRoutes(
    deleteShopFollowsController,
    authenticate.authenticate,
  ),
);
const locationProvider = process.env.GEOAPIFY_API_KEY?.trim()
  ? new GeoapifyLocationProvider({ apiKey: process.env.GEOAPIFY_API_KEY.trim() })
  : new UnconfiguredLocationProvider();
const locationSearchController = new LocationSearchController(locationProvider);
app.use(
  "/api/v1/locations",
  createLocationSearchRoutes(locationSearchController),
);
app.use(
  "/api/v1/locations",
  createGetLocationsRoutes(getLocationsController),
);
app.use(
  "/api/v1/locations",
  authenticate.authenticate,
  createCreateLocationsRoutes(createLocationsController),
);
app.use(
  "/api/v1/locations",
  createUpdateLocationsRoutes(
    updateLocationsController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/locations",
  createDeleteLocationsRoutes(
    deleteLocationsController,
    authenticate.authenticate,
  ),
);
app.use(
  "/api/v1/location-requests",
  createLocationRequestsRoutes(
    createLocationRequestsController,
    getLocationRequestsController,
    updateLocationRequestsController,
    deleteLocationRequestsController,
    authenticate.authenticate,
  ),
);

function createObjectStorage(): ObjectStorage {
  const hasS3 = Boolean(
    process.env.S3_ENDPOINT &&
      process.env.S3_REGION &&
      process.env.S3_ACCESS_KEY &&
      process.env.S3_SECRET_KEY &&
      process.env.S3_BUCKET,
  );
  if (!hasS3) {
    logger.warn("S3_* env vars not set; listing image uploads/deletes will return 503.");
    return new UnconfiguredObjectStorage();
  }
  // Load lazily because ObjectStorageConfig validates env vars at module load time.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { S3ObjectStorage, s3Client, objectStorageConfig } = require("./Infrastructure/object-storage");
  return new S3ObjectStorage(s3Client, objectStorageConfig);
}

const listingObjectStorage = createObjectStorage();
const listingImagesService = new ListingImagesService(
  new UploadListingImagesRepository(),
  new GetListingImagesRepository(),
  new DeleteListingImagesRepository(),
  new ExistsListingImagesRepository(),
  listingObjectStorage,
  sequelize,
);
const listingsRepository = new ListingsRepository();
const listingsService = new ListingsService(
  listingsRepository,
  listingImagesService,
  getPermissionService,
  sequelize,
);
const listingsController = new ListingsController(listingsService);

const recommendationProvider = new UnconfiguredRecommendationProvider();
const recommendationBuffer = new RecommendationBufferService(redis);
const recommendationsService = new RecommendationsService(
  recommendationProvider,
  recommendationBuffer,
  listingsRepository,
  listingImagesService,
);
const recommendationsController = new RecommendationsController(
  recommendationsService,
);

app.use(
  "/api/v1/listings",
  createListingsRoutes(
    listingsController,
    authenticate.authenticate,
    (req, res, next) => {
      void recommendationsController.getRecommendations(req, res, next);
    },
  ),
);

// Deprecated compatibility mount — migrate consumers to GET /api/v1/listings/feed.
app.use(
  "/api/v1/recommendations",
  createRecommendationsRoutes(recommendationsController, authenticate.authenticate),
);

const routingProvider = process.env.GEOAPIFY_API_KEY?.trim()
  ? new GeoapifyRoutingProvider({ apiKey: process.env.GEOAPIFY_API_KEY.trim() })
  : new UnconfiguredRoutingProvider();

const resellerService = new ResellerService(sequelize);
const resellerController = new ResellerController(resellerService);
const logisticsService = new LogisticsService(sequelize, routingProvider);
const logisticsController = new LogisticsController(logisticsService);

const ordersRepository = new OrdersRepository();
const paymentProvider = process.env.CHAPA_SECRET_KEY?.trim()
  ? new ChapaPaymentProvider({ secretKey: process.env.CHAPA_SECRET_KEY.trim() })
  : new UnconfiguredPaymentProvider();
const ordersService = new OrdersService(
  ordersRepository,
  paymentProvider,
  sequelize,
  {
    routingProvider,
    onPaymentConfirmed: async (orderId, tx) => {
      await resellerService.accrueCommissionsForOrder(orderId, tx);
    },
  },
);
const ordersController = new OrdersController(ordersService);

app.use(
  "/api/v1/orders",
  createOrdersRoutes(ordersController, authenticate.authenticate),
);
app.use(
  "/api/v1/logistics",
  createLogisticsRoutes(logisticsController, authenticate.authenticate),
);
app.use(
  "/api/v1/reseller",
  createResellerRoutes(resellerController, authenticate.authenticate),
);
app.use(
  "/api/v1/interactions",
  createInteractionsRoutes(authenticate.authenticate),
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

const openApiDocumentPath = path.resolve(__dirname, "../docs/openapi3.x.json");

try {
  const openApiDocument: unknown = JSON.parse(
    readFileSync(openApiDocumentPath, "utf8"),
  );

  if (typeof openApiDocument !== "object" || openApiDocument === null) {
    throw new Error("The OpenAPI document must be a JSON object.");
  }

  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
} catch (error) {
  logger.warn(
    { err: error, path: openApiDocumentPath },
    "OpenAPI document is unavailable; /api-docs is disabled.",
  );
}

app.use(errorHandler);

export default app;
