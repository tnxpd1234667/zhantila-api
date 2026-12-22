
import os from "node:os";
import path from "node:path";

export const FILE_UPLOAD_CONFIG = {
  // Temporary location for incoming files.
  // Can be overridden through environment configuration.
  tempDirectory:
    process.env.FILE_UPLOAD_TEMP_DIR ??
    path.join(os.tmpdir(), "zhantila-uploads"),

  // Maximum size of one uploaded image: 5 MB.
  maxFileSize: 5 * 1024 * 1024,

  // Maximum number of files in one request.
  maxFiles: 10,

  // Accepted image MIME types.
  allowedMimeTypes: [
    "image/jpeg",
    "image/png",
    "image/webp",
  ],
} as const;
