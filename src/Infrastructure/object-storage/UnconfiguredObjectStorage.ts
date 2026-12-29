import { ApplicationError } from "../../cross-cutting/error_handling/application-error";
import type { ObjectStorage, UploadObjectInput } from "./ObjectStorage";

/**
 * Safe fallback adapter used when `S3_*` environment variables are not configured.
 * Allows listing reads/CRUD to start and serve normally while returning an explicit
 * HTTP 503 error for image upload/delete/existence operations.
 */
export class UnconfiguredObjectStorage implements ObjectStorage {
  private fail(): never {
    throw new ApplicationError(
      "Object storage is not configured on this server. Set S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY, and S3_BUCKET.",
      { statusCode: 503, code: "LISTING_IMAGE_STORAGE_UNAVAILABLE" },
    );
  }

  async upload(_input: UploadObjectInput): Promise<void> {
    this.fail();
  }

  async delete(_key: string): Promise<void> {
    this.fail();
  }

  async exists(_key: string): Promise<boolean> {
    this.fail();
  }

  getPublicUrl(key: string): string {
    return key;
  }
}
