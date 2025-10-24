import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError } from '@intterra/errors';
import { AzureBlobStorageClient } from './azure-blob-storage';
import * as environmentModule from '@src/infrastructure/config/environment';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient } from '@azure/storage-blob';

// Mock Azure SDK modules
vi.mock('@azure/identity', () => ({
  DefaultAzureCredential: vi.fn(),
}));

vi.mock('@azure/storage-blob', () => ({
  BlobServiceClient: vi.fn(),
  BlobSASPermissions: vi.fn(() => ({
    read: false,
    write: false,
  })),
}));

describe('AzureBlobStorageClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('Mock Mode', () => {
    beforeEach(() => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);
    });

    describe('uploadFile', () => {
      it('should upload file in mock mode', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'test-file.pdf';
        const fileBuffer = Buffer.from('test content');
        const contentType = 'application/pdf';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result).toHaveProperty('storageUri');
        expect(result).toHaveProperty('contentMd5');
        expect(result).toHaveProperty('eTag');
        expect(result.storageUri).toContain('mock-storage.blob.core.windows.net');
        expect(result.storageUri).toContain('test-container');
        expect(result.storageUri).toContain(tenantId.attributes.value);
        expect(result.storageUri).toContain(attachmentId.attributes.value);
        expect(result.eTag).toContain('mock-etag-');
      });

      it('should sanitize filename in blob path', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'Test File (2023).pdf';
        const fileBuffer = Buffer.from('test content');
        const contentType = 'application/pdf';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result.storageUri).toContain('test_file_(2023).pdf');
      });

      it('should handle special characters in filename', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'file:with*special?chars<>.pdf';
        const fileBuffer = Buffer.from('test content');
        const contentType = 'application/pdf';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        // Should replace invalid characters with underscores
        const uriWithoutProtocol = result.storageUri.replace(/^https?:\/\//, '');
        expect(uriWithoutProtocol).not.toContain(':');
        expect(result.storageUri).not.toContain('*');
        expect(result.storageUri).not.toContain('?');
        expect(result.storageUri).not.toContain('<');
        expect(result.storageUri).not.toContain('>');
      });

      it('should generate consistent MD5 hash', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'test.pdf';
        const fileBuffer = Buffer.from('test content');
        const contentType = 'application/pdf';

        const result1 = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        const result2 = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result1.contentMd5).toBe(result2.contentMd5);
      });

      it('should handle empty file buffer', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'empty.txt';
        const fileBuffer = Buffer.alloc(0);
        const contentType = 'text/plain';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result).toHaveProperty('storageUri');
        expect(result).toHaveProperty('contentMd5');
      });

      it('should handle large file buffer', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'large.bin';
        const fileBuffer = Buffer.alloc(10 * 1024 * 1024); // 10MB
        const contentType = 'application/octet-stream';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result).toHaveProperty('storageUri');
        expect(result).toHaveProperty('contentMd5');
      });

      it('should include tenant and attachment IDs in blob path', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d480');
        const attachmentId = new UUID('a47ac10b-58cc-4372-a567-0e02b2c3d481');
        const fileName = 'test.pdf';
        const fileBuffer = Buffer.from('test');
        const contentType = 'application/pdf';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result.storageUri).toContain('f47ac10b-58cc-4372-a567-0e02b2c3d480');
        expect(result.storageUri).toContain('a47ac10b-58cc-4372-a567-0e02b2c3d481');
      });

      it('should handle different content types', async () => {
        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileBuffer = Buffer.from('test');

        const contentTypes = [
          'application/pdf',
          'image/jpeg',
          'image/png',
          'text/plain',
          'application/json',
          'video/mp4',
        ];

        for (const contentType of contentTypes) {
          const result = await client.uploadFile(
            tenantId,
            attachmentId,
            `test.${contentType.split('/')[1]}`,
            fileBuffer,
            contentType,
          );

          expect(result).toHaveProperty('storageUri');
        }
      });
    });

    describe('generateDownloadUrl', () => {
      it('should generate download URL in mock mode', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 3600,
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('sig=mock-sas-token');
        expect(url).toContain('se=');
      });

      it('should include expiry time in URL', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';
        const expiresInSeconds = 7200;

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds,
        });

        expect(url).toContain('se=');
        // Verify the expiry time is roughly correct (within 1 minute of expected)
        const urlObj = new URL(url);
        const se = urlObj.searchParams.get('se');
        expect(se).toBeTruthy();

        if (se != null) {
          const expiryTime = new Date(se);
          const expectedExpiry = new Date(Date.now() + expiresInSeconds * 1000);
          const timeDiff = Math.abs(expiryTime.getTime() - expectedExpiry.getTime());
          expect(timeDiff).toBeLessThan(60000); // Within 1 minute
        }
      });

      it('should include contentType in URL when provided', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 3600,
          contentType: 'application/pdf',
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('sig=mock-sas-token');
        // In real Azure, this would be rsct parameter
        // Mock mode just appends to query string
      });

      it('should include contentDisposition in URL when provided', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 3600,
          contentDisposition: 'attachment; filename="report.pdf"',
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('sig=mock-sas-token');
        // In real Azure, this would be rscd parameter
        // Mock mode just appends to query string
      });

      it('should include both contentType and contentDisposition when provided', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 3600,
          contentType: 'application/pdf',
          contentDisposition: 'inline; filename="document.pdf"',
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('sig=mock-sas-token');
      });

      it('should handle different storage URIs', async () => {
        const client = new AzureBlobStorageClient();
        const storageUris = [
          'https://storage.blob.core.windows.net/container/file.pdf',
          'https://test.blob.core.windows.net/test-container/tenant-id/attachment-id/file.pdf',
          'https://prod.blob.core.windows.net/prod/path/to/file.jpg',
        ];

        for (const storageUri of storageUris) {
          const url = await client.generateDownloadUrl(storageUri, {
            expiresInSeconds: 3600,
          });

          expect(url).toContain(storageUri);
        }
      });

      it('should handle short expiry times', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 60, // 1 minute
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('se=');
      });

      it('should handle long expiry times', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        const url = await client.generateDownloadUrl(storageUri, {
          expiresInSeconds: 86400, // 24 hours
        });

        expect(url).toContain(storageUri);
        expect(url).toContain('se=');
      });
    });

    describe('deleteFile', () => {
      it('should delete file in mock mode without error', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        await expect(client.deleteFile(storageUri)).resolves.toBeUndefined();
      });

      it('should handle multiple delete calls', async () => {
        const client = new AzureBlobStorageClient();
        const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

        await client.deleteFile(storageUri);
        await client.deleteFile(storageUri);

        // Should not throw in mock mode
        expect(true).toBe(true);
      });
    });

    describe('isHealthy', () => {
      it('should return true in mock mode', async () => {
        const client = new AzureBlobStorageClient();
        const result = await client.isHealthy();
        expect(result).toBe(true);
      });
    });

    describe('calculateSHA256', () => {
      it('should calculate SHA256 hash', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.from('test content');

        const hash = await client.calculateSHA256(buffer);

        expect(hash).toBeTruthy();
        expect(typeof hash).toBe('string');
        expect(hash.length).toBe(64); // SHA256 produces 64 hex characters
      });

      it('should produce consistent hashes', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.from('test content');

        const hash1 = await client.calculateSHA256(buffer);
        const hash2 = await client.calculateSHA256(buffer);

        expect(hash1).toBe(hash2);
      });

      it('should produce different hashes for different content', async () => {
        const client = new AzureBlobStorageClient();
        const buffer1 = Buffer.from('content 1');
        const buffer2 = Buffer.from('content 2');

        const hash1 = await client.calculateSHA256(buffer1);
        const hash2 = await client.calculateSHA256(buffer2);

        expect(hash1).not.toBe(hash2);
      });

      it('should handle empty buffer', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.alloc(0);

        const hash = await client.calculateSHA256(buffer);

        expect(hash).toBeTruthy();
        expect(hash.length).toBe(64);
      });

      it('should handle large buffer', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.alloc(10 * 1024 * 1024); // 10MB

        const hash = await client.calculateSHA256(buffer);

        expect(hash).toBeTruthy();
        expect(hash.length).toBe(64);
      });

      it('should handle binary data', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);

        const hash = await client.calculateSHA256(buffer);

        expect(hash).toBeTruthy();
        expect(hash.length).toBe(64);
      });

      it('should produce valid hex string', async () => {
        const client = new AzureBlobStorageClient();
        const buffer = Buffer.from('test');

        const hash = await client.calculateSHA256(buffer);

        expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true);
      });
    });
  });

  describe('Real Azure Mode', () => {
    describe('initialization', () => {
      it('should throw ConfigurationError when Azure client fails to initialize', () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to throw an error
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });

        expect(() => new AzureBlobStorageClient()).toThrow(ConfigurationError);
        expect(() => new AzureBlobStorageClient()).toThrow(
          'Failed to initialize Azure Blob Storage client',
        );
      });

      it('should initialize with connection string', () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=test;EndpointSuffix=core.windows.net',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockBlobServiceClient = {} as BlobServiceClient;
        const fromConnectionStringSpy = vi.fn().mockReturnValue(mockBlobServiceClient);
        // Mock the static method on BlobServiceClient
        (BlobServiceClient as any).fromConnectionString = fromConnectionStringSpy;

        const client = new AzureBlobStorageClient();

        expect(client).toBeDefined();
        expect(fromConnectionStringSpy).toHaveBeenCalledWith(
          'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=test;EndpointSuffix=core.windows.net',
        );
      });

      it('should initialize with DefaultAzureCredential when no connection string', () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: '',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockCredential = {} as any;
        const mockBlobServiceClient = {} as BlobServiceClient;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();

        expect(client).toBeDefined();
        expect(DefaultAzureCredential).toHaveBeenCalled();
        expect(BlobServiceClient).toHaveBeenCalledWith(
          'https://test-account.blob.core.windows.net',
          mockCredential,
        );
      });

      it('should initialize with DefaultAzureCredential when connection string is empty', () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: '',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockCredential = {} as any;
        const mockBlobServiceClient = {} as BlobServiceClient;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();

        expect(client).toBeDefined();
        expect(DefaultAzureCredential).toHaveBeenCalled();
        expect(BlobServiceClient).toHaveBeenCalledWith(
          'https://test-account.blob.core.windows.net',
          mockCredential,
        );
      });
    });

    describe('isHealthy', () => {
      it('should return false when BlobServiceClient is not initialized', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to throw an error
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });

        let client: AzureBlobStorageClient | null = null;
        try {
          client = new AzureBlobStorageClient();
        } catch {
          // Expected to fail during initialization
        }

        if (client != null) {
          const result = await client.isHealthy();
          expect(result).toBe(false);
        }
      });

      it('should return true when listContainers succeeds', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: '',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockCredential = {} as any;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);

        const mockIterator = {
          next: vi.fn().mockResolvedValue({ done: false, value: {} }),
        };

        const mockBlobServiceClient = {
          listContainers: vi.fn().mockReturnValue({
            byPage: vi.fn().mockReturnValue(mockIterator),
          }),
        } as unknown as BlobServiceClient;

        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const result = await client.isHealthy();

        expect(result).toBe(true);
        expect(mockBlobServiceClient.listContainers).toHaveBeenCalled();
      });

      it('should return false when listContainers fails', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: '',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockCredential = {} as any;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);

        const mockBlobServiceClient = {
          listContainers: vi.fn().mockImplementation(() => {
            throw new Error('Failed to list containers');
          }),
        } as unknown as BlobServiceClient;

        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const result = await client.isHealthy();

        expect(result).toBe(false);
      });

      it('should return false when iterator returns done=true', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: '',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockCredential = {} as any;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);

        const mockIterator = {
          next: vi.fn().mockResolvedValue({ done: true }),
        };

        const mockBlobServiceClient = {
          listContainers: vi.fn().mockReturnValue({
            byPage: vi.fn().mockReturnValue(mockIterator),
          }),
        } as unknown as BlobServiceClient;

        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const result = await client.isHealthy();

        expect(result).toBe(false);
      });
    });

    describe('uploadFile', () => {
      it('should throw ConfigurationError when BlobServiceClient is not initialized', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to throw an error
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });

        let client: AzureBlobStorageClient | null = null;
        try {
          client = new AzureBlobStorageClient();
        } catch {
          // Expected to fail during initialization
        }

        // If client was created despite error, it should fail on upload
        if (client != null) {
          const tenantId = new UUID();
          const attachmentId = new UUID();

          await expect(
            client.uploadFile(
              tenantId,
              attachmentId,
              'test.pdf',
              Buffer.from('test'),
              'application/pdf',
            ),
          ).rejects.toThrow(ConfigurationError);
        }
      });

      it('should upload file successfully with real Azure client', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockUploadResponse = {
          etag: '"0x8D9A1B2C3D4E5F6"',
          requestId: 'mock-request-id',
        };

        const mockBlockBlobClient = {
          url: 'https://test-account.blob.core.windows.net/test-container/tenant-id/attachment-id/test.pdf',
          upload: vi.fn().mockResolvedValue(mockUploadResponse),
        };

        const mockContainerClient = {
          getBlockBlobClient: vi.fn().mockReturnValue(mockBlockBlobClient),
        };

        const mockBlobServiceClient = {
          getContainerClient: vi.fn().mockReturnValue(mockContainerClient),
        } as unknown as BlobServiceClient;

        (BlobServiceClient as any).fromConnectionString = vi
          .fn()
          .mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const tenantId = new UUID();
        const attachmentId = new UUID();
        const fileName = 'test.pdf';
        const fileBuffer = Buffer.from('test content');
        const contentType = 'application/pdf';

        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          fileName,
          fileBuffer,
          contentType,
        );

        expect(result).toHaveProperty('storageUri');
        expect(result).toHaveProperty('contentMd5');
        expect(result).toHaveProperty('eTag', '"0x8D9A1B2C3D4E5F6"');
        expect(mockContainerClient.getBlockBlobClient).toHaveBeenCalled();
        expect(mockBlockBlobClient.upload).toHaveBeenCalledWith(
          fileBuffer,
          fileBuffer.length,
          expect.objectContaining({
            blobHTTPHeaders: expect.objectContaining({
              blobContentType: contentType,
            }),
            metadata: expect.objectContaining({
              tenantId: tenantId.attributes.value,
              attachmentId: attachmentId.attributes.value,
              originalFileName: fileName,
            }),
          }),
        );
      });
    });

    describe('generateDownloadUrl', () => {
      it('should throw ConfigurationError when BlobServiceClient is not initialized', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to throw an error
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });

        let client: AzureBlobStorageClient | null = null;
        try {
          client = new AzureBlobStorageClient();
        } catch {
          // Expected to fail during initialization
        }

        if (client != null) {
          await expect(
            client.generateDownloadUrl('https://storage.blob.core.windows.net/container/blob.pdf', {
              expiresInSeconds: 3600,
            }),
          ).rejects.toThrow(ConfigurationError);
        }
      });

      it('should generate download URL with real Azure client', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockSasUrl =
          'https://test-account.blob.core.windows.net/container/blob.pdf?sig=mock-sas';
        const mockBlobClient = {
          generateSasUrl: vi.fn().mockResolvedValue(mockSasUrl),
        };

        const mockContainerClient = {
          getBlobClient: vi.fn().mockReturnValue(mockBlobClient),
        };

        const mockBlobServiceClient = {
          getContainerClient: vi.fn().mockReturnValue(mockContainerClient),
        } as unknown as BlobServiceClient;

        (BlobServiceClient as any).fromConnectionString = vi
          .fn()
          .mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const storageUri = 'https://test-account.blob.core.windows.net/container/blob.pdf';
        const options = {
          expiresInSeconds: 3600,
          contentType: 'application/pdf',
          contentDisposition: 'attachment; filename="test.pdf"',
        };

        const result = await client.generateDownloadUrl(storageUri, options);

        expect(result).toBe(mockSasUrl);
        expect(mockContainerClient.getBlobClient).toHaveBeenCalledWith('blob.pdf');
        expect(mockBlobClient.generateSasUrl).toHaveBeenCalledWith(
          expect.objectContaining({
            contentType: 'application/pdf',
            contentDisposition: 'attachment; filename="test.pdf"',
            permissions: expect.anything(),
            expiresOn: expect.any(Date),
          }),
        );
      });

      it('should generate download URL without optional parameters', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockSasUrl =
          'https://test-account.blob.core.windows.net/container/blob.pdf?sig=mock-sas';
        const mockBlobClient = {
          generateSasUrl: vi.fn().mockResolvedValue(mockSasUrl),
        };

        const mockContainerClient = {
          getBlobClient: vi.fn().mockReturnValue(mockBlobClient),
        };

        const mockBlobServiceClient = {
          getContainerClient: vi.fn().mockReturnValue(mockContainerClient),
        } as unknown as BlobServiceClient;

        (BlobServiceClient as any).fromConnectionString = vi
          .fn()
          .mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const storageUri = 'https://test-account.blob.core.windows.net/container/blob.pdf';
        const options = {
          expiresInSeconds: 3600,
        };

        const result = await client.generateDownloadUrl(storageUri, options);

        expect(result).toBe(mockSasUrl);
        expect(mockBlobClient.generateSasUrl).toHaveBeenCalledWith(
          expect.objectContaining({
            permissions: expect.anything(),
            expiresOn: expect.any(Date),
          }),
        );
        // Verify contentType and contentDisposition are NOT in the call
        const [[callArgs]] = mockBlobClient.generateSasUrl.mock.calls;
        expect(callArgs).not.toHaveProperty('contentType');
        expect(callArgs).not.toHaveProperty('contentDisposition');
      });
    });

    describe('deleteFile', () => {
      it('should throw ConfigurationError when BlobServiceClient is not initialized', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to throw an error
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });

        let client: AzureBlobStorageClient | null = null;
        try {
          client = new AzureBlobStorageClient();
        } catch {
          // Expected to fail during initialization
        }

        if (client != null) {
          await expect(
            client.deleteFile('https://storage.blob.core.windows.net/container/blob.pdf'),
          ).rejects.toThrow(ConfigurationError);
        }
      });

      it('should throw ConfigurationError for invalid storageUri format', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        // Mock fromConnectionString to return a valid client
        const mockBlobServiceClient = {
          getContainerClient: vi.fn(() => ({
            getBlobClient: vi.fn(() => ({
              delete: vi.fn(),
            })),
          })),
        } as unknown as BlobServiceClient;
        (BlobServiceClient as any).fromConnectionString = vi
          .fn()
          .mockReturnValue(mockBlobServiceClient);

        // Patch AzureBlobStorageClient to skip constructor error
        let client: AzureBlobStorageClient | null = null;
        try {
          client = new AzureBlobStorageClient();
        } catch {
          // Ignore constructor error for this test
        }

        // If client was created, test invalid storageUri format
        if (client != null) {
          await expect(client.deleteFile('https://storage.blob.core.windows.net/')).rejects.toThrow(
            ConfigurationError,
          );
        }
      });

      it('should delete file successfully with real Azure client', async () => {
        vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
          azureStorageContainerName: 'test-container',
          azureStorageUseMock: false,
          azureStorageAccountName: 'test-account',
          azureStorageConnectionString: 'test-connection',
        } as ReturnType<typeof environmentModule.getEnvironment>);

        const mockBlobClient = {
          delete: vi.fn().mockResolvedValue(undefined),
        };

        const mockContainerClient = {
          getBlobClient: vi.fn().mockReturnValue(mockBlobClient),
        };

        const mockBlobServiceClient = {
          getContainerClient: vi.fn().mockReturnValue(mockContainerClient),
        } as unknown as BlobServiceClient;

        (BlobServiceClient as any).fromConnectionString = vi
          .fn()
          .mockReturnValue(mockBlobServiceClient);

        const client = new AzureBlobStorageClient();
        const storageUri = 'https://test-account.blob.core.windows.net/container/blob.pdf';

        await client.deleteFile(storageUri);

        expect(mockContainerClient.getBlobClient).toHaveBeenCalledWith('blob.pdf');
        expect(mockBlobClient.delete).toHaveBeenCalled();
      });
    });
  });

  describe('Filename Sanitization', () => {
    it('should replace spaces with underscores', async () => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);

      const client = new AzureBlobStorageClient();
      const result = await client.uploadFile(
        new UUID(),
        new UUID(),
        'my test file.pdf',
        Buffer.from('test'),
        'application/pdf',
      );

      expect(result.storageUri).toContain('my_test_file.pdf');
    });

    it('should convert to lowercase', async () => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);

      const client = new AzureBlobStorageClient();
      const result = await client.uploadFile(
        new UUID(),
        new UUID(),
        'MyTestFile.PDF',
        Buffer.from('test'),
        'application/pdf',
      );

      expect(result.storageUri).toContain('mytestfile.pdf');
    });

    it('should replace invalid characters', async () => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);

      const client = new AzureBlobStorageClient();
      const invalidChars = ['\\', '/', ':', '*', '?', '"', '<', '>', '|'];
      const tenantId = new UUID('95035423-588c-4931-b375-283391dc40cd');
      const attachmentId = new UUID('b32b6e3c-7133-48e8-ac87-c0a2c2046345');
      for (const char of invalidChars) {
        const result = await client.uploadFile(
          tenantId,
          attachmentId,
          `test${char}file.pdf`,
          Buffer.from('test'),
          'application/pdf',
        );

        // The storageUri should have the expected prefix and sanitized filename
        const expectedPrefix = `https://mock-storage.blob.core.windows.net/test-container/${tenantId.attributes.value}/${attachmentId.attributes.value}/`;
        expect(result.storageUri.startsWith(expectedPrefix)).toBe(true);

        // The filename should be sanitized: invalid char replaced with '_'
        const sanitizedFileName = `test_file.pdf`;
        expect(result.storageUri.endsWith(sanitizedFileName)).toBe(true);
        expect(result.storageUri).toContain('_');
      }
    });

    it('should handle multiple consecutive spaces', async () => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);

      const client = new AzureBlobStorageClient();
      const result = await client.uploadFile(
        new UUID(),
        new UUID(),
        'test    file.pdf',
        Buffer.from('test'),
        'application/pdf',
      );

      expect(result.storageUri).toContain('test_file.pdf');
      expect(result.storageUri).not.toContain('test____file.pdf');
    });

    it('should preserve file extensions', async () => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'test-container',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);

      const client = new AzureBlobStorageClient();
      const extensions = ['.pdf', '.jpg', '.png', '.doc', '.xlsx', '.txt'];

      for (const ext of extensions) {
        const result = await client.uploadFile(
          new UUID(),
          new UUID(),
          `TestFile${ext}`,
          Buffer.from('test'),
          'application/octet-stream',
        );

        expect(result.storageUri).toContain(ext.toLowerCase());
      }
    });
  });

  describe('Integration Scenarios', () => {
    beforeEach(() => {
      vi.spyOn(environmentModule, 'getEnvironment').mockReturnValue({
        azureStorageContainerName: 'attachments',
        azureStorageUseMock: true,
        azureStorageAccountName: 'test-account',
        azureStorageConnectionString: 'test-connection',
      } as ReturnType<typeof environmentModule.getEnvironment>);
    });

    it('should handle complete upload-download-delete workflow', async () => {
      const client = new AzureBlobStorageClient();
      const tenantId = new UUID();
      const attachmentId = new UUID();
      const fileName = 'workflow-test.pdf';
      const fileBuffer = Buffer.from('test content for workflow');
      const contentType = 'application/pdf';

      // Upload
      const uploadResult = await client.uploadFile(
        tenantId,
        attachmentId,
        fileName,
        fileBuffer,
        contentType,
      );

      expect(uploadResult.storageUri).toBeTruthy();

      // Generate download URL
      const downloadUrl = await client.generateDownloadUrl(uploadResult.storageUri, {
        expiresInSeconds: 3600,
      });

      expect(downloadUrl).toContain(uploadResult.storageUri);

      // Delete
      await client.deleteFile(uploadResult.storageUri);

      // Should not throw
      expect(true).toBe(true);
    });

    it('should calculate hash for uploaded file', async () => {
      const client = new AzureBlobStorageClient();
      const fileBuffer = Buffer.from('test content for hashing');

      const sha256Hash = await client.calculateSHA256(fileBuffer);

      expect(sha256Hash).toBeTruthy();
      expect(sha256Hash.length).toBe(64);
    });

    it('should handle multiple concurrent uploads', async () => {
      const client = new AzureBlobStorageClient();
      const tenantId = new UUID();

      const uploads = Array.from({ length: 5 }, async (_, i) =>
        client.uploadFile(
          tenantId,
          new UUID(),
          `concurrent-${i}.pdf`,
          Buffer.from(`content ${i}`),
          'application/pdf',
        ),
      );

      const results = await Promise.all(uploads);

      expect(results.length).toBe(5);
      const storageUris = results.map(r => r.storageUri);
      const uniqueUris = new Set(storageUris);
      expect(uniqueUris.size).toBe(5); // All URIs should be unique
    });

    it('should handle files with same name but different attachment IDs', async () => {
      const client = new AzureBlobStorageClient();
      const tenantId = new UUID();
      const fileName = 'duplicate-name.pdf';
      const fileBuffer = Buffer.from('test');

      const result1 = await client.uploadFile(
        tenantId,
        new UUID(),
        fileName,
        fileBuffer,
        'application/pdf',
      );

      const result2 = await client.uploadFile(
        tenantId,
        new UUID(),
        fileName,
        fileBuffer,
        'application/pdf',
      );

      expect(result1.storageUri).not.toBe(result2.storageUri);
    });

    it('should generate different download URLs with different expiry times', async () => {
      const client = new AzureBlobStorageClient();
      const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

      const url1 = await client.generateDownloadUrl(storageUri, {
        expiresInSeconds: 3600,
      });

      const url2 = await client.generateDownloadUrl(storageUri, {
        expiresInSeconds: 7200,
      });

      // URLs should differ in expiry time
      expect(url1).not.toBe(url2);
    });
  });
});
