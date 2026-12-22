import { unlink } from "node:fs/promises";

/**
 * Best-effort removal of Multer temporary files. Cleanup must never replace the
 * original request error, so every failure is intentionally ignored here.
 */
export async function removeTemporaryFiles(
  files: ReadonlyArray<{ path?: string }>,
): Promise<void> {
  await Promise.allSettled(
    files.map(async (file) => {
      if (file.path) {
        await unlink(file.path);
      }
    }),
  );
}
