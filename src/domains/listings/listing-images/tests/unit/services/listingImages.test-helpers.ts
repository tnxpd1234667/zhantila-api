import { jest } from "@jest/globals";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { ListingImages } from "../../../../../../../src/Infrastructure/postgres-sequelize/models/ListingImages";

export const LISTING_ID = "50000000-0000-4000-8000-000000000001";
export const OTHER_LISTING_ID = "50000000-0000-4000-8000-000000000002";
export const IMAGE_ID = "60000000-0000-4000-8000-000000000001";
export const OBJECT_KEY = `listings/${LISTING_ID}/${IMAGE_ID}.png`;

export function buildFile(name = "image.png"): Express.Multer.File {
  return {
    fieldname: "images",
    originalname: name,
    encoding: "7bit",
    mimetype: "image/png",
    size: 128,
    destination: "/tmp",
    filename: name,
    path: `/tmp/${name}`,
  } as unknown as Express.Multer.File;
}

export function buildVerifiedFile(file: Express.Multer.File) {
  return {
    path: file.path,
    originalName: file.originalname,
    contentType: "image/png" as const,
    extension: "png" as const,
    sizeBytes: file.size,
    width: 10,
    height: 10,
  };
}

export function buildImageRow(
  overrides: Partial<ListingImages> = {},
): ListingImages {
  return {
    id: IMAGE_ID,
    listingId: LISTING_ID,
    objectKey: OBJECT_KEY,
    displayOrder: 0,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as unknown as ListingImages;
}

export function createTransactionHarness() {
  const commitMock = jest.fn<() => Promise<void>>();
  commitMock.mockResolvedValue(undefined);

  const rollbackMock = jest.fn<() => Promise<void>>();
  rollbackMock.mockResolvedValue(undefined);

  const transaction = {
    commit: commitMock,
    rollback: rollbackMock,
  } as unknown as Transaction;

  const transactionMock = jest.fn<() => Promise<Transaction>>();
  transactionMock.mockResolvedValue(transaction);

  return {
    transaction,
    commitMock,
    rollbackMock,
    transactionMock,
    sequelize: {
      transaction: transactionMock,
    } as unknown as Sequelize,
  };
}
