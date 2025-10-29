/* eslint-disable @typescript-eslint/class-methods-use-this */
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { DownloadUrlOptions, IStorageClient, UploadResult } from 'domain/interfaces';
import { AzureBlobStorageClient } from './azure-blob-storage';
import crypto from 'crypto';

export class MockStorageClient implements IStorageClient {
  public containerName = 'mock-container';
  async uploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    _contentType: string,
  ): Promise<UploadResult> {
    const blobName = AzureBlobStorageClient.generateBlobName(tenantId, attachmentId, fileName);
    const mockStorageUri = `https://mock-storage.blob.core.windows.net/${this.containerName}/${blobName}`;
    const contentMd5 = AzureBlobStorageClient.calculateMD5(fileBuffer);

    return Promise.resolve({
      storageUri: mockStorageUri,
      contentMd5: Buffer.from(contentMd5).toString('base64'),
      eTag: `mock-etag-${Date.now()}`,
    });
  }

  async generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string> {
    // For mock implementation, just return the storage URI with a fake SAS token
    return Promise.resolve(
      `${storageUri}?sig=mock-sas-token&se=${new Date(
        Date.now() + options.expiresInSeconds * 1000,
      ).toISOString()}`,
    );
  }

  async deleteFile(_storageUri: string): Promise<void> {
    // Mock implementation - do nothing
    return Promise.resolve();
  }

  async calculateSHA256(buffer: Buffer): Promise<string> {
    const hash = crypto.createHash('sha256');
    hash.update(buffer);
    return Promise.resolve(hash.digest('hex'));
  }

  async isHealthy(): Promise<boolean> {
    return Promise.resolve(true);
  }
}
