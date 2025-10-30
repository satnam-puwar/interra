import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UploadResult {
  storageUri: string;
  contentMd5: string;
  eTag?: string | undefined;
}

export interface DownloadUrlOptions {
  expiresInSeconds: number;
  contentType?: string;
  contentDisposition?: string;
}

export interface IStorageClient {
  uploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    contentType: string,
  ): Promise<UploadResult>;

  generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string>;

  deleteFile(storageUri: string): Promise<void>;

  calculateSHA256(buffer: Buffer): Promise<string>;

  isHealthy(): Promise<boolean>;
}
