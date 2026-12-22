import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

import type { ObjectStorage } from "./ObjectStorage";
import type { UploadObjectInput } from "./ObjectStorage";

import { s3Client } from "./S3Client";
import { objectStorageConfig } from "./ObjectStorageConfig";

export class S3ObjectStorage implements ObjectStorage {
  /**
   * Upload an object to the configured S3 bucket.
   */
  async upload(input: UploadObjectInput): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: objectStorageConfig.bucket,
      Key: input.key,
      Body: input.body,
      ContentLength: input.sizeBytes,
      ContentType: input.contentType,
    });

    await s3Client.send(command);
  }

  /**
   * Delete an object from the configured S3 bucket.
   */
  async delete(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: objectStorageConfig.bucket,
      Key: key,
    });

    await s3Client.send(command);
  }

  /**
   * Check whether an object exists.
   */
  async exists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: objectStorageConfig.bucket,
        Key: key,
      });

      await s3Client.send(command);

      return true;
    } catch (error: unknown) {
      const statusCode = (
        error as { $metadata?: { httpStatusCode?: number } }
      )?.$metadata?.httpStatusCode;

      const errorName = (error as { name?: string })?.name;

      if (
        statusCode === 404 ||
        errorName === "NotFound" ||
        errorName === "NoSuchKey"
      ) {
        return false;
      }

      // Authentication, network, and other errors must not
      // be mistaken for a missing object.
      throw error;
    }
  }

  /**
   * Build the public URL for an object.
   */
  getPublicUrl(key: string): string {
    const baseUrl = objectStorageConfig.publicBaseUrl.replace(/\/+$/, "");

    const encodedKey = key
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    return `${baseUrl}/${encodedKey}`;
  }
}