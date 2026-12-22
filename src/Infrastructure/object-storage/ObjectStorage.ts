import { Readable } from "node:stream";

export interface UploadObjectInput {
  key: string;
  body: Readable;
  contentType: string;
  sizeBytes: number;
}

export interface ObjectStorage {
  upload(input: UploadObjectInput): Promise<void>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  getPublicUrl(key: string): string;
}
