import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import type { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';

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
  private blobServiceClient: BlobServiceClient | null = null;
  private containerName: string;
  private useMock: boolean;

  constructor() {
    this.containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'attachments';
    
    // Use mock implementation if no Azure configuration is provided
    this.useMock = !process.env.AZURE_STORAGE_ACCOUNT_NAME;

    if (!this.useMock) {
      try {
        const credential = new DefaultAzureCredential();
        this.blobServiceClient = new BlobServiceClient(
          `https://${process.env.AZURE_STORAGE_ACCOUNT_NAME}.blob.core.windows.net`,
          credential,
        );
      } catch (error) {
        console.warn('Failed to initialize Azure Blob Storage client, using mock implementation:', error);
        this.useMock = true;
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
    if (this.useMock || !this.blobServiceClient) {
      return this.mockUploadFile(tenantId, attachmentId, fileName, fileBuffer, contentType);
    }

    const blobName = this.generateBlobName(tenantId, attachmentId, fileName);
    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);

    const contentMd5 = this.calculateMD5Sync(fileBuffer);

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
      eTag: uploadResponse.etag || '',
    };
  }

  async generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string> {
    if (this.useMock || !this.blobServiceClient) {
      // For mock implementation, just return the storage URI with a fake SAS token
      return `${storageUri}?sig=mock-sas-token&se=${new Date(Date.now() + options.expiresInSeconds * 1000).toISOString()}`;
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
    return `${storageUri}?sig=sas-token&se=${expiresOn.toISOString()}`;
  }

  async deleteFile(_storageUri: string): Promise<void> {
    if (this.useMock || !this.blobServiceClient) {
      // Mock implementation - do nothing
      return;
    }

    // Real implementation would delete the blob
    // const blobClient = new BlobClient(storageUri, credential);
    // await blobClient.delete();
  }

  private mockUploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    _contentType: string,
  ): UploadResult {
    const blobName = this.generateBlobName(tenantId, attachmentId, fileName);
    const mockStorageUri = `https://mock-storage.blob.core.windows.net/${this.containerName}/${blobName}`;
    const contentMd5 = this.calculateMD5Sync(fileBuffer);

    return {
      storageUri: mockStorageUri,
      contentMd5: Buffer.from(contentMd5).toString('base64'),
      eTag: `mock-etag-${Date.now()}`,
    };
  }

  private generateBlobName(tenantId: UUID, attachmentId: UUID, fileName: string): string {
    const sanitizedFileName = this.sanitizeFilename(fileName);
    return `${tenantId.attributes.value}/${attachmentId.attributes.value}/${sanitizedFileName}`;
  }

  private sanitizeFilename(filename: string): string {
    // Remove or replace characters that aren't valid in blob names
    // Azure blob names can't contain: \ / : * ? " < > |
    return filename
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .toLowerCase();
  }

  private calculateMD5Sync(buffer: Buffer): Uint8Array {
    const hash = crypto.createHash('md5');
    hash.update(buffer);
    return hash.digest();
  }

  async calculateSHA256(buffer: Buffer): Promise<string> {
    const hash = crypto.createHash('sha256');
    hash.update(buffer);
    return `sha256:${hash.digest('hex')}`;
  }
}
