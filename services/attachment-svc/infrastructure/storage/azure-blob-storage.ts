import { DefaultAzureCredential } from '@azure/identity';
import { BlobSASPermissions, BlobServiceClient } from '@azure/storage-blob';
import { getEnvironment } from '@src/infrastructure/config/environment';
import type { DownloadUrlOptions, IStorageClient, UploadResult } from '@domain/interfaces';
import { ConfigurationError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';

export class AzureBlobStorageClient implements IStorageClient {
  private readonly blobServiceClient?: BlobServiceClient | null = null;
  private readonly containerName: string;
  private readonly useMock: boolean;

  constructor() {
    const env = getEnvironment();
    this.containerName = env.azureStorageContainerName;

    // Use mock implementation if no Azure configuration is provided
    this.useMock = env.azureStorageUseMock;

    if (!this.useMock) {
      try {
        if (env.azureStorageConnectionString != null && env.azureStorageConnectionString !== '') {
          this.blobServiceClient = BlobServiceClient.fromConnectionString(
            env.azureStorageConnectionString,
          );
        } else {
          const credential = new DefaultAzureCredential();
          this.blobServiceClient = new BlobServiceClient(
            `https://${env.azureStorageAccountName}.blob.core.windows.net`,
            credential,
          );
        }
      } catch (error) {
        console.warn(
          'Failed to initialize Azure Blob Storage client, using mock implementation:',
          error,
        );
        throw new ConfigurationError('Failed to initialize Azure Blob Storage client');
      }
    }
  }

  async isHealthy(): Promise<boolean> {
    if (this.useMock) {
      return true;
    }

    if (this.blobServiceClient == null) {
      return false;
    }

    try {
      // Try to list containers as a health check
      const iter = this.blobServiceClient.listContainers().byPage({ maxPageSize: 1 });
      const { done } = await iter.next();
      return !(done ?? false);
    } catch {
      return false;
    }
  }

  async uploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    contentType: string,
  ): Promise<UploadResult> {
    if (this.useMock) {
      return this.mockUploadFile(tenantId, attachmentId, fileName, fileBuffer, contentType);
    }

    if (this.blobServiceClient == undefined || this.blobServiceClient == null) {
      throw new ConfigurationError('BlobServiceClient is not initialized');
    }

    const blobName = AzureBlobStorageClient.generateBlobName(tenantId, attachmentId, fileName);
    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);

    const contentMd5 = AzureBlobStorageClient.calculateMD5(fileBuffer);

    const uploadResponse = await blockBlobClient.upload(fileBuffer, fileBuffer.length, {
      blobHTTPHeaders: {
        blobContentType: contentType,
        blobContentMD5: contentMd5,
      },
      metadata: {
        tenantId: tenantId.attributes.value,
        attachmentId: attachmentId.attributes.value,
        originalFileName: fileName,
      },
    });

    return {
      storageUri: blockBlobClient.url,
      contentMd5: Buffer.from(contentMd5).toString('base64'),
      eTag: uploadResponse.etag ?? '',
    };
  }

  async generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string> {
    if (this.useMock) {
      // For mock implementation, just return the storage URI with a fake SAS token
      return `${storageUri}?sig=mock-sas-token&se=${new Date(
        Date.now() + options.expiresInSeconds * 1000,
      ).toISOString()}`;
    }

    if (this.blobServiceClient == undefined || this.blobServiceClient == null) {
      throw new ConfigurationError('BlobServiceClient is not initialized');
    }

    // Parse the storageUri to get container and blob name
    const url = new URL(storageUri);
    const [, containerName, ...blobPathParts] = url.pathname.split('/');
    const blobName = blobPathParts.join('/');

    if (!containerName || !blobName) {
      throw new ConfigurationError('Invalid storageUri format');
    }

    const containerClient = this.blobServiceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);

    // Set permissions
    const permissions = new BlobSASPermissions();
    permissions.read = true;

    // Set expiry
    const expiresOn = new Date();
    expiresOn.setSeconds(expiresOn.getSeconds() + options.expiresInSeconds);

    // Generate SAS token
    const sasOptions: Parameters<typeof blobClient.generateSasUrl>[0] = {
      permissions,
      expiresOn,
    };

    if (options.contentType !== undefined) {
      sasOptions.contentType = options.contentType;
    }

    if (options.contentDisposition !== undefined) {
      sasOptions.contentDisposition = options.contentDisposition;
    }

    const sasUrl = await blobClient.generateSasUrl(sasOptions);

    return sasUrl;
  }

  async deleteFile(storageUri: string): Promise<void> {
    if (this.useMock) {
      // Mock implementation - do nothing
      return;
    }

    if (this.blobServiceClient == undefined || this.blobServiceClient == null) {
      throw new ConfigurationError('BlobServiceClient is not initialized');
    }

    // Real implementation would delete the blob
    // Parse the storageUri to get container and blob name
    const url = new URL(storageUri);
    const [, containerName, ...blobPathParts] = url.pathname.split('/');
    const blobName = blobPathParts.join('/');

    if (!containerName || !blobName) {
      throw new ConfigurationError('Invalid storageUri format');
    }

    // Use the initialized blobServiceClient to get the container and blob client
    const containerClient = this.blobServiceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);

    await blobClient.delete();
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async calculateSHA256(buffer: Buffer): Promise<string> {
    const hash = crypto.createHash('sha256');
    hash.update(buffer);
    return Promise.resolve(hash.digest('hex'));
  }

  private mockUploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    _contentType: string,
  ): UploadResult {
    const blobName = AzureBlobStorageClient.generateBlobName(tenantId, attachmentId, fileName);
    const mockStorageUri = `https://mock-storage.blob.core.windows.net/${this.containerName}/${blobName}`;
    const contentMd5 = AzureBlobStorageClient.calculateMD5(fileBuffer);

    return {
      storageUri: mockStorageUri,
      contentMd5: Buffer.from(contentMd5).toString('base64'),
      eTag: `mock-etag-${Date.now()}`,
    };
  }

  private static generateBlobName(tenantId: UUID, attachmentId: UUID, fileName: string): string {
    const sanitizedFileName = AzureBlobStorageClient.sanitizeFilename(fileName);
    return `${tenantId.attributes.value}/${attachmentId.attributes.value}/${sanitizedFileName}`;
  }

  private static sanitizeFilename(filename: string): string {
    // Remove or replace characters that aren't valid in blob names
    // Azure blob names can't contain: \ / : * ? " < > |
    return filename
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .toLowerCase();
  }

  private static calculateMD5(buffer: Buffer): Uint8Array {
    const hash = crypto.createHash('md5');
    hash.update(buffer);
    return hash.digest();
  }
}
