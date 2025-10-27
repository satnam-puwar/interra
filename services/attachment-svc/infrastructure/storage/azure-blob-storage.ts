import { DefaultAzureCredential } from '@azure/identity';
import { BlobSASPermissions, BlobServiceClient } from '@azure/storage-blob';
import type { DownloadUrlOptions, IStorageClient, UploadResult } from '@domain/interfaces';
import { ConfigurationError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';

export class AzureBlobStorageClient implements IStorageClient {
  private readonly blobServiceClient: BlobServiceClient;

  constructor(
    private readonly containerName: string,
    private readonly azureStorageAccountName?: string,
    private readonly azureStorageConnectionString?: string,
  ) {
    try {
      //   support connection string for non-production environments
      if (this.azureStorageConnectionString != null && this.azureStorageConnectionString !== '') {
        this.blobServiceClient = BlobServiceClient.fromConnectionString(
          this.azureStorageConnectionString,
        );
      } else {
        if (this.azureStorageAccountName != null && this.azureStorageAccountName.trim() == '') {
          throw new ConfigurationError('Azure Storage Account Name is required');
        }
        const credential = new DefaultAzureCredential();
        this.blobServiceClient = new BlobServiceClient(
          `https://${this.azureStorageAccountName}.blob.core.windows.net`,
          credential,
        );
      }
    } catch (error) {
      console.warn('Failed to initialize Azure Blob Storage client', error);
      throw new ConfigurationError('Failed to initialize Azure Blob Storage client');
    }
  }

  async isHealthy(): Promise<boolean> {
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
      eTag: uploadResponse.etag,
    };
  }

  async generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string> {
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

  static generateBlobName(tenantId: UUID, attachmentId: UUID, fileName: string): string {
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

  static calculateMD5(buffer: Buffer): Uint8Array {
    const hash = crypto.createHash('md5');
    hash.update(buffer);
    return hash.digest();
  }
}
