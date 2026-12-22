import { imageSizeFromFile } from "image-size/fromFile";
import { ApplicationError } from "../../cross-cutting/error_handling/application-error";
import { FILE_UPLOAD_CONFIG } from "./FileUploadConfig";

export type SupportedImageMimeType =
  | "image/jpeg"
  | "image/png"
  | "image/webp";

export type SupportedImageExtension = "jpg" | "png" | "webp";

export interface VerifiedImageFile {
  path: string;
  originalName: string;
  contentType: SupportedImageMimeType;
  extension: SupportedImageExtension;
  sizeBytes: number;
  width: number;
  height: number;
}

interface DetectedImageType {
  contentType: SupportedImageMimeType;
  extension: SupportedImageExtension;
}

const DETECTED_IMAGE_TYPES: Record<string, DetectedImageType> = {
  jpg: { contentType: "image/jpeg", extension: "jpg" },
  png: { contentType: "image/png", extension: "png" },
  webp: { contentType: "image/webp", extension: "webp" },
};

export class InvalidImageContentError extends ApplicationError {
  constructor(message: string, detail?: unknown) {
    super(message, {
      statusCode: 400,
      code: "INVALID_IMAGE_CONTENT",
      detail,
    });
  }
}

function isSupportedMimeType(
  value: string,
): value is SupportedImageMimeType {
  return (FILE_UPLOAD_CONFIG.allowedMimeTypes as readonly string[]).includes(
    value,
  );
}

/**
 * Multer's MIME filter can be spoofed by the client. This function reads the
 * file header with a maintained parser and verifies that the detected image
 * type matches the declared MIME type before any object is uploaded.
 */
export async function verifyImageFile(
  file: Express.Multer.File,
): Promise<VerifiedImageFile> {
  if (!file.path) {
    throw new InvalidImageContentError(
      `The uploaded image "${file.originalname}" could not be read.`,
    );
  }

  if (!isSupportedMimeType(file.mimetype)) {
    throw new InvalidImageContentError(
      `"${file.originalname}" must be a JPEG, PNG, or WebP image.`,
      { declaredContentType: file.mimetype },
    );
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new InvalidImageContentError(
      `The uploaded image "${file.originalname}" is empty.`,
    );
  }

  let detectedDimensions: Awaited<ReturnType<typeof imageSizeFromFile>>;

  try {
    detectedDimensions = await imageSizeFromFile(file.path);
  } catch (error) {
    throw new InvalidImageContentError(
      `The uploaded file "${file.originalname}" is not a valid image.`,
      { cause: error instanceof Error ? error.message : String(error) },
    );
  }

  const detectedType = detectedDimensions.type
    ? DETECTED_IMAGE_TYPES[detectedDimensions.type]
    : undefined;

  if (!detectedType) {
    throw new InvalidImageContentError(
      `The uploaded file "${file.originalname}" is not a JPEG, PNG, or WebP image.`,
      { detectedType: detectedDimensions.type ?? "unknown" },
    );
  }

  if (detectedType.contentType !== file.mimetype) {
    throw new InvalidImageContentError(
      `The content of "${file.originalname}" does not match its declared content type.`,
      {
        declaredContentType: file.mimetype,
        detectedContentType: detectedType.contentType,
      },
    );
  }

  if (!detectedDimensions.width || !detectedDimensions.height) {
    throw new InvalidImageContentError(
      `The uploaded image "${file.originalname}" has invalid dimensions.`,
    );
  }

  return {
    path: file.path,
    originalName: file.originalname,
    contentType: detectedType.contentType,
    extension: detectedType.extension,
    sizeBytes: file.size,
    width: detectedDimensions.width,
    height: detectedDimensions.height,
  };
}

export async function verifyImageFiles(
  files: Express.Multer.File[],
): Promise<VerifiedImageFile[]> {
  const verified: VerifiedImageFile[] = [];

  for (const file of files) {
    verified.push(await verifyImageFile(file));
  }

  return verified;
}
