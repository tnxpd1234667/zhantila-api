import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { LocationRequests } from "../../../../../../src/Infrastructure/postgres-sequelize/models/LocationRequests";
import { DeleteLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/deleteLocationRequests.repository";

const LOCATION_REQUEST_ID = "30000000-0000-4000-8000-000000000001";

describe("DeleteLocationRequestsRepository", () => {
  let repository: DeleteLocationRequestsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;
    repository = new DeleteLocationRequestsRepository();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("constructs without invoking any model operation", () => {
    const destroyMock = jest.spyOn(LocationRequests, "destroy");
    const updateMock = jest.spyOn(LocationRequests, "update");
    const findMock = jest.spyOn(LocationRequests, "findByPk");

    const instance = new DeleteLocationRequestsRepository();

    expect(instance).toBeInstanceOf(DeleteLocationRequestsRepository);
    expect(destroyMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
    expect(findMock).not.toHaveBeenCalled();
  });

  it("hard deletes by id using the supplied transaction", async () => {
    const destroyMock = jest
      .spyOn(LocationRequests, "destroy")
      .mockResolvedValue(1 as never);

    await repository.deleteLocationRequest(LOCATION_REQUEST_ID, transaction);

    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledWith({
      where: { id: LOCATION_REQUEST_ID },
      transaction,
    });
  });

  it("returns true when one row is deleted", async () => {
    jest.spyOn(LocationRequests, "destroy").mockResolvedValue(1 as never);

    const result = await repository.deleteLocationRequest(
      LOCATION_REQUEST_ID,
      transaction,
    );

    expect(result).toBe(true);
  });

  it("returns true when multiple rows are deleted", async () => {
    jest.spyOn(LocationRequests, "destroy").mockResolvedValue(2 as never);

    const result = await repository.deleteLocationRequest(
      LOCATION_REQUEST_ID,
      transaction,
    );

    expect(result).toBe(true);
  });

  it("returns false when no matching row is deleted", async () => {
    jest.spyOn(LocationRequests, "destroy").mockResolvedValue(0 as never);

    const result = await repository.deleteLocationRequest(
      LOCATION_REQUEST_ID,
      transaction,
    );

    expect(result).toBe(false);
  });

  it("does not soft delete or perform extra reads", async () => {
    const destroyMock = jest
      .spyOn(LocationRequests, "destroy")
      .mockResolvedValue(1 as never);
    const updateMock = jest.spyOn(LocationRequests, "update");
    const findOneMock = jest.spyOn(LocationRequests, "findOne");

    await repository.deleteLocationRequest(LOCATION_REQUEST_ID, transaction);

    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(updateMock).not.toHaveBeenCalled();
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it("propagates model and database errors", async () => {
    const databaseError = new Error("delete failed");
    jest
      .spyOn(LocationRequests, "destroy")
      .mockRejectedValue(databaseError as never);

    const promise = repository.deleteLocationRequest(
      LOCATION_REQUEST_ID,
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
