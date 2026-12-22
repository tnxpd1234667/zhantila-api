import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { removeTemporaryFiles } from "../../TempFileCleanup";

let temporaryDirectory: string;

describe("removeTemporaryFiles", () => {
  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(
      path.join(os.tmpdir(), "zhantila-temp-cleanup-"),
    );
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it("removes every supplied temporary file", async () => {
    const firstPath = path.join(temporaryDirectory, "first.png");
    const secondPath = path.join(temporaryDirectory, "second.png");
    await writeFile(firstPath, "first");
    await writeFile(secondPath, "second");

    await removeTemporaryFiles([
      { path: firstPath },
      { path: secondPath },
    ]);

    await expect(access(firstPath)).rejects.toThrow();
    await expect(access(secondPath)).rejects.toThrow();
  });

  it("does not throw when a file has already been removed", async () => {
    const missingPath = path.join(temporaryDirectory, "missing.png");

    await expect(
      removeTemporaryFiles([{ path: missingPath }]),
    ).resolves.toBeUndefined();
  });

  it("ignores entries without a path", async () => {
    await expect(removeTemporaryFiles([{}])).resolves.toBeUndefined();
  });
});
