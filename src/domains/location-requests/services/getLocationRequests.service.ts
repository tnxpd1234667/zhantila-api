import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { GetLocationsService } from "../../locations/services/getLocations.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../users/errors/user.errors";
import { GetUsersService } from "../../users/services/getUsers.service";
import {
  LocationRequestNotFoundError,
  LocationRequestReadError,
} from "../errors/locationRequest.errors";
import type { GetLocationRequestsRepository } from "../repositories/getLocationRequests.repository";
import type {
  GetAllLocationRequestsResponse,
  GetLocationRequestResponse,
  GetOneLocationRequestResponse,
} from "../response-schemas/getLocationRequests.schema";
import type { GetAllLocationRequestsParams } from "../types/getLocationRequests.type";

export class GetLocationRequestsService {
  constructor(
    private readonly getPermissionService: GetPermissionService,
    private readonly getLocationsService: GetLocationsService,
    private readonly getUsersService: GetUsersService,
    private readonly getLocationRequestsRepository: GetLocationRequestsRepository,
  ) {}

  async getAllLocationRequests(
    userId: string,
    payload: GetAllLocationRequestsParams,
    transaction?: Transaction,
  ): Promise<GetAllLocationRequestsResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isReadAll = await this.getPermissionService.getPermission(
      userId,
      "location_request.read_all",
    );

    if (!isReadAll) {
      if (
        !payload.requested_by_user_id ||
        payload.requested_by_user_id !== userId
      ) {
        throw new ForbiddenError();
      }

      const canReadSelf = await this.getPermissionService.getPermission(
        userId,
        "location_request.read_self",
      );

      if (!canReadSelf) {
        throw new ForbiddenError();
      }
    }

    const repositoryPayload: GetAllLocationRequestsParams = {
      ...payload,
      requested_by_user_id: isReadAll
        ? payload.requested_by_user_id
        : userId,
    };

    try {
      const result =
        await this.getLocationRequestsRepository.getAllLocationRequests(
          repositoryPayload,
          transaction,
        );

      const locationIds = [
        ...new Set(
          result.data
            .map((request) => request.parent_location_id)
            .filter((id): id is string => id !== null),
        ),
      ];
      const locationsById = new Map<string, { id: string; name: string }>();

      if (locationIds.length > 0) {
        const locations = await this.getLocationsService.getLocationsByIds(
          locationIds,
          transaction,
        );

        for (const location of locations) {
          locationsById.set(location.id, { id: location.id, name: location.name });
        }
      }

      const userIds = [
        ...new Set(
          result.data
            .map((request) => request.requested_by_user_id)
            .filter((id): id is string => id !== null),
        ),
      ];
      const usersById = new Map<string, { id: string; display_name: string }>();

      if (userIds.length > 0) {
        const profiles = await this.getUsersService.getPublicProfilesByIds(
          userIds,
          transaction,
        );

        for (const profile of profiles) {
          usersById.set(profile.id, {
            id: profile.id,
            display_name: profile.display_name,
          });
        }
      }

      const data: GetLocationRequestResponse[] = result.data.map((request) => ({
        id: request.id,
        requested_name: request.requested_name,
        requested_type: request.requested_type,
        parent_location: request.parent_location_id
          ? locationsById.get(request.parent_location_id) ?? null
          : null,
        country_code: request.country_code,
        latitude: request.latitude,
        longitude: request.longitude,
        status: request.status,
        requested_by_user_id: request.requested_by_user_id,
        requested_by_user: request.requested_by_user_id
          ? usersById.get(request.requested_by_user_id) ?? null
          : null,
        created_at: request.created_at,
        updated_at: request.updated_at,
      }));

      return { data, meta: result.meta };
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationRequestReadError(error);
    }
  }

  async getOneLocationRequest(
    userId: string,
    locationRequestId: string,
    transaction?: Transaction,
  ): Promise<GetOneLocationRequestResponse> {
    if (!userId) {
      throw new UnauthorizedError();
    }

    const isReadOne = await this.getPermissionService.getPermission(
      userId,
      "location_request.read_one",
    );

    try {
      const request =
        await this.getLocationRequestsRepository.getOneLocationRequest(
          locationRequestId,
          transaction,
        );

      if (!request) {
        throw new LocationRequestNotFoundError();
      }

      if (!isReadOne) {
        if (
          !request.requested_by_user_id ||
          request.requested_by_user_id !== userId
        ) {
          throw new ForbiddenError();
        }

        const canReadSelf = await this.getPermissionService.getPermission(
          userId,
          "location_request.read_self",
        );

        if (!canReadSelf) {
          throw new ForbiddenError();
        }
      }

      let parentLocation: { id: string; name: string } | null = null;

      if (request.parent_location_id) {
        const parent = await this.getLocationsService.getOneLocation(
          request.parent_location_id,
          transaction,
        );

        if (parent) {
          parentLocation = { id: parent.id, name: parent.name };
        }
      }

      let requestedByUser: { id: string; display_name: string } | null = null;

      if (request.requested_by_user_id) {
        const profiles = await this.getUsersService.getPublicProfilesByIds(
          [request.requested_by_user_id],
          transaction,
        );
        const profile = profiles.find(
          (item) => item.id === request.requested_by_user_id,
        );

        if (profile) {
          requestedByUser = {
            id: profile.id,
            display_name: profile.display_name,
          };
        }
      }

      return {
        id: request.id,
        requested_name: request.requested_name,
        requested_type: request.requested_type,
        parent_location: parentLocation,
        country_code: request.country_code,
        latitude: request.latitude,
        longitude: request.longitude,
        status: request.status,
        requested_by_user_id: request.requested_by_user_id,
        requested_by_user: requestedByUser,
        created_at: request.created_at,
        updated_at: request.updated_at,
      };
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new LocationRequestReadError(error);
    }
  }
}
