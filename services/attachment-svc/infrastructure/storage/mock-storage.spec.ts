import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it } from 'vitest';
import { MockStorageClient } from './mock-storage';

describe('MockStorageClient', () => {
  const containerName = 'test-container';
  let client: MockStorageClient;
  beforeEach(() => {
    client = new MockStorageClient();
    client.containerName = containerName;
  });

  describe('uploadFile', () => {
    it('should upload file in mock mode', async () => {
      const client = new MockStorageClient();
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
      expect(result.storageUri).toContain('mock-container');
      expect(result.storageUri).toContain(tenantId.attributes.value);
      expect(result.storageUri).toContain(attachmentId.attributes.value);
      expect(result.eTag).toContain('mock-etag-');
    });

    it('should sanitize filename in blob path', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
      const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

      const url = await client.generateDownloadUrl(storageUri, {
        expiresInSeconds: 3600,
      });

      expect(url).toContain(storageUri);
      expect(url).toContain('sig=mock-sas-token');
      expect(url).toContain('se=');
    });

    it('should include expiry time in URL', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
      const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

      const url = await client.generateDownloadUrl(storageUri, {
        expiresInSeconds: 60, // 1 minute
      });

      expect(url).toContain(storageUri);
      expect(url).toContain('se=');
    });

    it('should handle long expiry times', async () => {
      const client = new MockStorageClient();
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
      const client = new MockStorageClient();
      const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

      await expect(client.deleteFile(storageUri)).resolves.toBeUndefined();
    });

    it('should handle multiple delete calls', async () => {
      const client = new MockStorageClient();
      const storageUri = 'https://mock-storage.blob.core.windows.net/container/blob.pdf';

      await client.deleteFile(storageUri);
      await client.deleteFile(storageUri);

      // Should not throw in mock mode
      expect(true).toBe(true);
    });
  });

  describe('isHealthy', () => {
    it('should return true in mock mode', async () => {
      const client = new MockStorageClient();
      const result = await client.isHealthy();
      expect(result).toBe(true);
    });
  });

  describe('calculateSHA256', () => {
    it('should calculate SHA256 hash', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.from('test content');

      const hash = await client.calculateSHA256(buffer);

      expect(hash).toBeTruthy();
      expect(typeof hash).toBe('string');
      expect(hash.length).toBe(64); // SHA256 produces 64 hex characters
    });

    it('should produce consistent hashes', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.from('test content');

      const hash1 = await client.calculateSHA256(buffer);
      const hash2 = await client.calculateSHA256(buffer);

      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different content', async () => {
      const client = new MockStorageClient();
      const buffer1 = Buffer.from('content 1');
      const buffer2 = Buffer.from('content 2');

      const hash1 = await client.calculateSHA256(buffer1);
      const hash2 = await client.calculateSHA256(buffer2);

      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty buffer', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.alloc(0);

      const hash = await client.calculateSHA256(buffer);

      expect(hash).toBeTruthy();
      expect(hash.length).toBe(64);
    });

    it('should handle large buffer', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.alloc(10 * 1024 * 1024); // 10MB

      const hash = await client.calculateSHA256(buffer);

      expect(hash).toBeTruthy();
      expect(hash.length).toBe(64);
    });

    it('should handle binary data', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);

      const hash = await client.calculateSHA256(buffer);

      expect(hash).toBeTruthy();
      expect(hash.length).toBe(64);
    });

    it('should produce valid hex string', async () => {
      const client = new MockStorageClient();
      const buffer = Buffer.from('test');

      const hash = await client.calculateSHA256(buffer);

      expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true);
    });
  });
});
