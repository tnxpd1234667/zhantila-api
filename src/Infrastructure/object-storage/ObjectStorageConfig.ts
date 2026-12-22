
const requiredEnv = [
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_ACCESS_KEY",
  "S3_SECRET_KEY",
  "S3_BUCKET",
] as const;

for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const objectStorageConfig = {
  endpoint: process.env.S3_ENDPOINT!,
  publicBaseUrl:
  process.env.S3_PUBLIC_BASE_URL ??
  `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}`,
  region: process.env.S3_REGION!,
  accessKeyId: process.env.S3_ACCESS_KEY!,
  secretAccessKey: process.env.S3_SECRET_KEY!,
  bucket: process.env.S3_BUCKET!,
  forcePathStyle: true,
} as const;