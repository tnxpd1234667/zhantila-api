import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../cross-cutting/error_handling/application-error";
import { FILE_UPLOAD_CONFIG } from "./FileUploadConfig";
import { removeTemporaryFiles } from "./TempFileCleanup";

// Ensure the temporary upload directory exists.
mkdirSync(FILE_UPLOAD_CONFIG.tempDirectory, {
  recursive: true,
});

// Map accepted MIME types to safe file extensions.
const mimeExtensions: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, FILE_UPLOAD_CONFIG.tempDirectory);
  },

  filename: (_req, file, callback) => {
    const extension = mimeExtensions[file.mimetype];

    callback(
      null,
      `${randomUUID()}${extension ?? path.extname(file.originalname)}`,
    );
  },
});

const fileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  callback,
) => {
  if (!FILE_UPLOAD_CONFIG.allowedMimeTypes.includes(
    file.mimetype as (typeof FILE_UPLOAD_CONFIG.allowedMimeTypes)[number],
  )) {
    callback(
      new Error("Unsupported file type. Only JPEG, PNG, and WebP are allowed."),
    );
    return;
  }

  callback(null, true);
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: FILE_UPLOAD_CONFIG.maxFileSize,
    files: FILE_UPLOAD_CONFIG.maxFiles,
  },
});

function toUploadError(error: unknown): ApplicationError {
  if (error instanceof ApplicationError) {
    return error;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return new ApplicationError(
        `Each image must be at most ${Math.floor(
          FILE_UPLOAD_CONFIG.maxFileSize / (1024 * 1024),
        )} MB.`,
        { statusCode: 413, code: "FILE_TOO_LARGE" },
      );
    }

    if (error.code === "LIMIT_FILE_COUNT") {
      return new ApplicationError(
        `At most ${FILE_UPLOAD_CONFIG.maxFiles} files may be uploaded per request.`,
        { statusCode: 400, code: "TOO_MANY_FILES" },
      );
    }

    return new ApplicationError("The file upload request is invalid.", {
      statusCode: 400,
      code: "INVALID_FILE_UPLOAD",
      detail: error.message,
    });
  }

  if (
    error instanceof Error &&
    error.message.startsWith("Unsupported file type")
  ) {
    return new ApplicationError(error.message, {
      statusCode: 400,
      code: "UNSUPPORTED_FILE_TYPE",
    });
  }

  return new ApplicationError("The file upload could not be processed.", {
    statusCode: 400,
    code: "FILE_UPLOAD_FAILED",
    cause: error,
  });
}

/**
 * Wraps a Multer middleware so its technical errors become application errors
 * and any partially written temporary files are removed.
 */
export function handleUploadErrors(
  middleware: RequestHandler,
): RequestHandler {
  return (req, res, next) => {
    middleware(req, res, (error?: unknown) => {
      if (!error) {
        next();
        return;
      }

      const uploadedFiles = Array.isArray(req.files)
        ? req.files
        : req.file
          ? [req.file]
          : [];

      void removeTemporaryFiles(uploadedFiles).finally(() => {
        next(toUploadError(error));
      });
    });
  };
}
