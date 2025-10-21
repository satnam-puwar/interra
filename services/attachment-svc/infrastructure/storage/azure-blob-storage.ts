import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import type { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';
import { getEnvironment } from '@config/environment';
import { ConfigurationError } from '@intterra/errors';

export interface UploadResult {
  storageUri: string;
  contentMd5: string;
  eTag: string;
}

export interface DownloadUrlOptions {
  expiresInSeconds: number;
  permissions: 'read' | 'read-write';
}

export class AzureBlobStorageClient {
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
        const credential = new DefaultAzureCredential();
        this.blobServiceClient = new BlobServiceClient(
          `https://${env.azureStorageAccountName}.blob.core.windows.net`,
          credential,
        );
      } catch (error) {
        console.warn(
          'Failed to initialize Azure Blob Storage client, using mock implementation:',
          error,
        );
        throw new ConfigurationError('Failed to initialize Azure Blob Storage client');
      }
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

    // Real implementation would use SAS token generation
    const expiresOn = new Date();
    expiresOn.setSeconds(expiresOn.getSeconds() + options.expiresInSeconds);

    const permissions = new BlobSASPermissions();
    permissions.read = true;
    if (options.permissions === 'read-write') {
      permissions.write = true;
    }

    // Note: This is a simplified implementation
    // Real implementation would need the blob client and proper credentials
    return Promise.resolve(`${storageUri}?sig=sas-token&se=${expiresOn.toISOString()}`);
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

  calculateSHA256(buffer: Buffer): Promise<string> {
    const hash = crypto.createHash('sha256');
    hash.update(buffer);
    return Promise.resolve(hash.digest('hex'));
  }
}
