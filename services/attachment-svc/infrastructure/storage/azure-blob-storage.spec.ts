import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError } from '@intterra/errors';
import { AzureBlobStorageClient } from './azure-blob-storage';
import { MockStorageClient } from './mock-storage';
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

function createMockBlobServiceClient(): AzureBlobStorageClient {
  const mockBlobServiceClient = {} as BlobServiceClient;
  const fromConnectionStringSpy = vi.fn().mockReturnValue(mockBlobServiceClient);
  (BlobServiceClient as any).fromConnectionString = fromConnectionStringSpy;
  const connectionString =
    'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=test;EndpointSuffix=core.windows.net';
  const client = new AzureBlobStorageClient('test-container', 'test-account', connectionString);
  return client;
}

describe('Storage Clients', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('Real Azure Mode', () => {
    describe('initialization', () => {
      it('should throw ConfigurationError when Azure client fails to initialize', () => {
        (BlobServiceClient as any).fromConnectionString = vi.fn().mockImplementation(() => {
          throw new Error('Connection string initialization failed');
        });
        expect(
          () => new AzureBlobStorageClient('test-container', 'test-account', 'test-connection'),
        ).toThrow(ConfigurationError);
        expect(
          () => new AzureBlobStorageClient('test-container', 'test-account', 'test-connection'),
        ).toThrow('Failed to initialize Azure Blob Storage client');
      });

      it('should initialize with connection string', () => {
        const mockBlobServiceClient = {} as BlobServiceClient;
        const fromConnectionStringSpy = vi.fn().mockReturnValue(mockBlobServiceClient);
        (BlobServiceClient as any).fromConnectionString = fromConnectionStringSpy;
        const connectionString =
          'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=test;EndpointSuffix=core.windows.net';
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          connectionString,
        );
        expect(client).toBeDefined();
        expect(fromConnectionStringSpy).toHaveBeenCalledWith(connectionString);
      });

      it('should initialize with DefaultAzureCredential when no connection string', () => {
        const mockCredential = {} as any;
        const mockBlobServiceClient = {} as BlobServiceClient;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);
        const client = new AzureBlobStorageClient('test-container', 'test-account', '');
        expect(client).toBeDefined();
        expect(DefaultAzureCredential).toHaveBeenCalled();
        expect(BlobServiceClient).toHaveBeenCalledWith(
          'https://test-account.blob.core.windows.net',
          mockCredential,
        );
      });

      it('should initialize with DefaultAzureCredential when connection string is empty', () => {
        const mockCredential = {} as any;
        const mockBlobServiceClient = {} as BlobServiceClient;
        vi.mocked(DefaultAzureCredential).mockReturnValue(mockCredential);
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);
        const client = new AzureBlobStorageClient('test-container', 'test-account', '');
        expect(client).toBeDefined();
        expect(DefaultAzureCredential).toHaveBeenCalled();
        expect(BlobServiceClient).toHaveBeenCalledWith(
          'https://test-account.blob.core.windows.net',
          mockCredential,
        );
      });
    });

    describe('isHealthy', () => {
      it('should return true when listContainers succeeds', async () => {
        const mockIterator = {
          next: vi.fn().mockResolvedValue({ done: false, value: {} }),
        };
        const byPageSpy = vi.fn().mockReturnValue(mockIterator);
        const listContainersSpy = vi.fn().mockReturnValue({ byPage: byPageSpy });
        const mockBlobServiceClient = {
          listContainers: listContainersSpy,
        } as unknown as BlobServiceClient;
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
        const result = await client.isHealthy();
        expect(result).toBe(true);
        expect(listContainersSpy).toHaveBeenCalled();
        expect(byPageSpy).toHaveBeenCalled();
        expect(mockIterator.next).toHaveBeenCalled();
      });

      it('should return false when listContainers fails', async () => {
        const listContainersSpy = vi.fn().mockImplementation(() => {
          throw new Error('fail');
        });
        const mockBlobServiceClient = {
          listContainers: listContainersSpy,
        } as unknown as BlobServiceClient;
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
        const result = await client.isHealthy();
        expect(result).toBe(false);
        expect(listContainersSpy).toHaveBeenCalled();
      });

      it('should return false when iterator returns done=true', async () => {
        const mockIterator = {
          next: vi.fn().mockResolvedValue({ done: true }),
        };
        const byPageSpy = vi.fn().mockReturnValue(mockIterator);
        const listContainersSpy = vi.fn().mockReturnValue({ byPage: byPageSpy });
        const mockBlobServiceClient = {
          listContainers: listContainersSpy,
        } as unknown as BlobServiceClient;
        vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
        const result = await client.isHealthy();
        expect(result).toBe(false);
        expect(listContainersSpy).toHaveBeenCalled();
        expect(byPageSpy).toHaveBeenCalled();
        expect(mockIterator.next).toHaveBeenCalled();
      });
    });

    describe('uploadFile', () => {
      it('should upload file successfully with real Azure client', async () => {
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
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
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
      it('should generate download URL with real Azure client', async () => {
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
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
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
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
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
      it('should throw ConfigurationError for invalid storageUri format', async () => {
        const client = createMockBlobServiceClient();
        await expect(client.deleteFile('https://storage.blob.core.windows.net/')).rejects.toThrow(
          ConfigurationError,
        );
      });

      it('should delete file successfully with real Azure client', async () => {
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
        const client = new AzureBlobStorageClient(
          'test-container',
          'test-account',
          'test-connection',
        );
        (client as any).blobServiceClient = mockBlobServiceClient;
        const storageUri = 'https://test-account.blob.core.windows.net/container/blob.pdf';
        await client.deleteFile(storageUri);
        expect(mockContainerClient.getBlobClient).toHaveBeenCalledWith('blob.pdf');
        expect(mockBlobClient.delete).toHaveBeenCalled();
      });
    });
  });

  describe('Filename Sanitization', () => {
    it('should replace spaces with underscores', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      // Mock getContainerClient and getBlockBlobClient for uploadFile
      const mockBlockBlobClient = {
        upload: vi.fn().mockResolvedValue({ etag: 'etag', requestId: 'reqid' }),
        url: 'https://test-account.blob.core.windows.net/mock-storage/uuid/uuid/test_file.pdf',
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
      vi.mocked(BlobServiceClient).mockReturnValue(mockBlobServiceClient);
      const client = new AzureBlobStorageClient('mock-storage', 'test-account', 'mock-connection');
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
        // The storageUri should contain the correct account, container, tenant, attachment, and sanitized filename
        expect(result.storageUri).toContain('test-account.blob.core.windows.net');
        expect(result.storageUri).toContain('mock-storage');
        // The filename should be sanitized: invalid char replaced with '_'
        const sanitizedFileName = `test_file.pdf`;
        expect(result.storageUri.endsWith(sanitizedFileName)).toBe(true);
        expect(result.storageUri).toContain('_');
      }
    });

    it('should handle multiple consecutive spaces', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
    // No environment config needed

    it('should handle complete upload-download-delete workflow', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
      const fileBuffer = Buffer.from('test content for hashing');

      const sha256Hash = await client.calculateSHA256(fileBuffer);

      expect(sha256Hash).toBeTruthy();
      expect(sha256Hash.length).toBe(64);
    });

    it('should handle multiple concurrent uploads', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      // The URIs should be different, so this should be true
      expect(result1.storageUri === result2.storageUri).toBe(false);
    });

    it('should generate different download URLs with different expiry times', async () => {
      const client = new MockStorageClient();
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
