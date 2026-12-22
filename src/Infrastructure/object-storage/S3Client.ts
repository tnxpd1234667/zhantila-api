import { S3Client } from "@aws-sdk/client-s3";
import { objectStorageConfig } from "./ObjectStorageConfig";

export const s3Client = new S3Client({
  endpoint: objectStorageConfig.endpoint,

  region: objectStorageConfig.region,

  credentials: {
    accessKeyId: objectStorageConfig.accessKeyId,
    secretAccessKey: objectStorageConfig.secretAccessKey,
  },

  forcePathStyle: objectStorageConfig.forcePathStyle,
});
