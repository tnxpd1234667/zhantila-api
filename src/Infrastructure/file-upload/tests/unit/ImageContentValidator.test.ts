import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  InvalidImageContentError,
  verifyImageFile,
} from "../../ImageContentValidator";

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII=",
  "base64",
);

let temporaryDirectory: string;

async function writeTemporaryFile(
  name: string,
  contents: Buffer,
): Promise<string> {
  const filePath = path.join(temporaryDirectory, name);
  await writeFile(filePath, contents);

  return filePath;
}

async function buildFile(
  filePath: string,
  mimetype: string,
): Promise<Express.Multer.File> {
  const fileStats = await stat(filePath);

  return {
    fieldname: "images",
    originalname: path.basename(filePath),
    encoding: "7bit",
    mimetype,
    size: fileStats.size,
    destination: temporaryDirectory,
    filename: path.basename(filePath),
    path: filePath,
  } as unknown as Express.Multer.File;
}

describe("verifyImageFile", () => {
  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(
      path.join(os.tmpdir(), "zhantila-image-validation-"),
    );
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it("accepts a PNG whose content matches its declared MIME type", async () => {
    const filePath = await writeTemporaryFile("valid.png", ONE_PIXEL_PNG);
    const file = await buildFile(filePath, "image/png");

    const result = await verifyImageFile(file);

    expect(result.contentType).toBe("image/png");
    expect(result.extension).toBe("png");
    expect(result.width).toBe(1);
    expect(result.height).toBe(1);
    expect(result.sizeBytes).toBe(file.size);
  });

  it("rejects a text file that claims to be a PNG", async () => {
    const filePath = await writeTemporaryFile(
      "spoofed.png",
      Buffer.from("this is not an image", "utf8"),
    );
    const file = await buildFile(filePath, "image/png");

    const promise = verifyImageFile(file);

    await expect(promise).rejects.toBeInstanceOf(
      InvalidImageContentError,
    );
  });

  it("rejects content that does not match the declared MIME type", async () => {
    const filePath = await writeTemporaryFile("mismatch.jpg", ONE_PIXEL_PNG);
    const file = await buildFile(filePath, "image/jpeg");

    const promise = verifyImageFile(file);

    await expect(promise).rejects.toBeInstanceOf(
      InvalidImageContentError,
    );
  });

  it("rejects unsupported declared MIME types before parsing", async () => {
    const filePath = await writeTemporaryFile("image.gif", ONE_PIXEL_PNG);
    const file = await buildFile(filePath, "image/gif");

    const promise = verifyImageFile(file);

    await expect(promise).rejects.toBeInstanceOf(
      InvalidImageContentError,
    );
  });

  it("rejects empty files", async () => {
    const filePath = await writeTemporaryFile(
      "empty.png",
      Buffer.alloc(0),
    );
    const file = await buildFile(filePath, "image/png");

    const promise = verifyImageFile(file);

    await expect(promise).rejects.toBeInstanceOf(
      InvalidImageContentError,
    );
  });
});
