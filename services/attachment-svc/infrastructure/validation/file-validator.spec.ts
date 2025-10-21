import { describe, it, expect, beforeEach } from 'vitest';
import { FileValidator } from './file-validator';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('FileValidator', () => {
  let validator: FileValidator;
  const tenantId = new UUID();
  const attachmentId = new UUID();

  beforeEach(() => {
    validator = new FileValidator({
      maxFileSize: 100 * 1024 * 1024, // 100MB
      allowedFileTypes: ['image/jpeg', 'image/png', 'application/pdf', 'text/plain'],
    });
  });

  describe('validateFileUpload', () => {
    it('should accept valid file with allowed content type', () => {
      const buffer = Buffer.from('test file content');

      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', 'test.jpg');
      }).not.toThrow();
    });

    it('should accept PDF files', () => {
      const buffer = Buffer.from('%PDF-1.4 test content');

      expect(() => {
        validator.validateFileUpload(buffer, 'application/pdf', 'document.pdf');
      }).not.toThrow();
    });

    it('should accept PNG files', () => {
      const buffer = Buffer.from('PNG test content');

      expect(() => {
        validator.validateFileUpload(buffer, 'image/png', 'image.png');
      }).not.toThrow();
    });

    it('should accept text files', () => {
      const buffer = Buffer.from('plain text content');

      expect(() => {
        validator.validateFileUpload(buffer, 'text/plain', 'notes.txt');
      }).not.toThrow();
    });

    it('should reject file with disallowed content type', () => {
      const buffer = Buffer.from('executable content');

      expect(() => {
        validator.validateFileUpload(buffer, 'application/x-msdownload', 'malware.exe');
      }).toThrow(BadValueError);
      expect(() => {
        validator.validateFileUpload(buffer, 'application/x-msdownload', 'malware.exe');
      }).toThrow('File type application/x-msdownload is not allowed');
    });

    it('should reject file exceeding size limit', () => {
      const largeBuffer = Buffer.alloc(101 * 1024 * 1024); // 101MB

      expect(() => {
        validator.validateFileUpload(largeBuffer, 'image/jpeg', 'large.jpg');
      }).toThrow(BadValueError);
      expect(() => {
        validator.validateFileUpload(largeBuffer, 'image/jpeg', 'large.jpg');
      }).toThrow('File size exceeds maximum allowed size of 100 MB');
    });

    it('should reject empty file', () => {
      const emptyBuffer = Buffer.from('');

      expect(() => {
        validator.validateFileUpload(emptyBuffer, 'image/jpeg', 'empty.jpg');
      }).toThrow(BadValueError);
      expect(() => {
        validator.validateFileUpload(emptyBuffer, 'image/jpeg', 'empty.jpg');
      }).toThrow('File cannot be empty');
    });

    it('should reject file with empty filename', () => {
      const buffer = Buffer.from('test content');

      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', '');
      }).toThrow(BadValueError);
      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', '');
      }).toThrow('Filename cannot be empty');
    });

    it('should reject file with whitespace-only filename', () => {
      const buffer = Buffer.from('test content');

      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', '   ');
      }).toThrow(BadValueError);
    });

    it('should accept file at exact size limit', () => {
      const buffer = Buffer.alloc(100 * 1024 * 1024); // Exactly 100MB

      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', 'maxsize.jpg');
      }).not.toThrow();
    });

    it('should accept file just under size limit', () => {
      const buffer = Buffer.alloc(99 * 1024 * 1024); // 99MB

      expect(() => {
        validator.validateFileUpload(buffer, 'image/jpeg', 'under.jpg');
      }).not.toThrow();
    });

    it('should reject file with invalid content type format', () => {
      const buffer = Buffer.from('test content');

      expect(() => {
        validator.validateFileUpload(buffer, 'invalid', 'file.txt');
      }).toThrow(BadValueError);
    });

    it('should handle various filename formats', () => {
      const buffer = Buffer.from('test content');

      const validFilenames = [
        'simple.jpg',
        'file-with-dashes.png',
        'file_with_underscores.pdf',
        'file.with.dots.txt',
        'file (with) parens.jpg',
        'file [with] brackets.png',
        'file with spaces.pdf',
      ];

      validFilenames.forEach(filename => {
        expect(() => {
          validator.validateFileUpload(buffer, 'image/jpeg', filename);
        }).not.toThrow();
      });
    });
  });

  describe('calculateFileHash', () => {
    it('should calculate SHA-256 hash of file buffer', () => {
      const buffer = Buffer.from('test file content');
      const hash = validator.calculateFileHash(buffer);

      expect(hash).toBeDefined();
      expect(hash).toHaveLength(64); // SHA-256 produces 64-character hex string
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should produce consistent hash for same content', () => {
      const buffer1 = Buffer.from('test content');
      const buffer2 = Buffer.from('test content');

      const hash1 = validator.calculateFileHash(buffer1);
      const hash2 = validator.calculateFileHash(buffer2);

      expect(hash1).toBe(hash2);
    });

    it('should produce different hash for different content', () => {
      const buffer1 = Buffer.from('content one');
      const buffer2 = Buffer.from('content two');

      const hash1 = validator.calculateFileHash(buffer1);
      const hash2 = validator.calculateFileHash(buffer2);

      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty buffer', () => {
      const buffer = Buffer.from('');
      const hash = validator.calculateFileHash(buffer);

      expect(hash).toBeDefined();
      expect(hash).toHaveLength(64);
      // SHA-256 of empty string is known value
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });

    it('should handle large files', () => {
      const largeBuffer = Buffer.alloc(10 * 1024 * 1024); // 10MB of zeros
      const hash = validator.calculateFileHash(largeBuffer);

      expect(hash).toBeDefined();
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should be case-insensitive (lowercase)', () => {
      const buffer = Buffer.from('TEST CONTENT');
      const hash = validator.calculateFileHash(buffer);

      expect(hash).toBe(hash.toLowerCase());
      expect(hash).not.toMatch(/[A-F]/);
    });
  });

  describe('generateStorageUri', () => {
    it('should generate storage URI with tenant and attachment ID', () => {
      const uri = validator.generateStorageUri(tenantId, attachmentId, 'document.pdf');

      expect(uri).toContain(tenantId.attributes.value);
      expect(uri).toContain(attachmentId.attributes.value);
      expect(uri).toContain('document.pdf');
    });

    it('should follow expected URI format', () => {
      const uri = validator.generateStorageUri(tenantId, attachmentId, 'test.jpg');

      expect(uri).toMatch(
        new RegExp(
          `^attachments/${tenantId.attributes.value}/${attachmentId.attributes.value}/test\\.jpg$`,
        ),
      );
    });

    it('should handle various filename formats', () => {
      const filenames = [
        'simple.pdf',
        'file-with-dashes.jpg',
        'file_with_underscores.png',
        'file with spaces.txt',
      ];

      filenames.forEach(filename => {
        const uri = validator.generateStorageUri(tenantId, attachmentId, filename);

        expect(uri).toContain(filename);
        expect(uri).toContain(tenantId.attributes.value);
        expect(uri).toContain(attachmentId.attributes.value);
      });
    });

    it('should generate unique URIs for same tenant but different attachments', () => {
      const attachmentId1 = new UUID();
      const attachmentId2 = new UUID();

      const uri1 = validator.generateStorageUri(tenantId, attachmentId1, 'file.pdf');
      const uri2 = validator.generateStorageUri(tenantId, attachmentId2, 'file.pdf');

      expect(uri1).not.toBe(uri2);
      expect(uri1).toContain(attachmentId1.attributes.value);
      expect(uri2).toContain(attachmentId2.attributes.value);
    });

    it('should generate unique URIs for different tenants', () => {
      const tenant1 = new UUID();
      const tenant2 = new UUID();

      const uri1 = validator.generateStorageUri(tenant1, attachmentId, 'file.pdf');
      const uri2 = validator.generateStorageUri(tenant2, attachmentId, 'file.pdf');

      expect(uri1).not.toBe(uri2);
      expect(uri1).toContain(tenant1.attributes.value);
      expect(uri2).toContain(tenant2.attributes.value);
    });
  });

  describe('Configuration', () => {
    it('should respect custom max file size', () => {
      const smallValidator = new FileValidator({
        maxFileSize: 1024, // 1KB
        allowedFileTypes: ['text/plain'],
      });

      const buffer = Buffer.alloc(2048); // 2KB

      expect(() => {
        smallValidator.validateFileUpload(buffer, 'text/plain', 'large.txt');
      }).toThrow('File size exceeds maximum allowed size of 0.001 MB');
    });

    it('should respect custom allowed file types', () => {
      const restrictedValidator = new FileValidator({
        maxFileSize: 100 * 1024 * 1024,
        allowedFileTypes: ['text/plain'],
      });

      const buffer = Buffer.from('test');

      expect(() => {
        restrictedValidator.validateFileUpload(buffer, 'text/plain', 'allowed.txt');
      }).not.toThrow();

      expect(() => {
        restrictedValidator.validateFileUpload(buffer, 'image/jpeg', 'not-allowed.jpg');
      }).toThrow('File type image/jpeg is not allowed');
    });

    it('should support multiple allowed file types', () => {
      const multiTypeValidator = new FileValidator({
        maxFileSize: 100 * 1024 * 1024,
        allowedFileTypes: [
          'image/jpeg',
          'image/png',
          'image/gif',
          'application/pdf',
          'application/msword',
        ],
      });

      const buffer = Buffer.from('test');

      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'];

      allowedTypes.forEach(contentType => {
        expect(() => {
          multiTypeValidator.validateFileUpload(buffer, contentType, 'file.ext');
        }).not.toThrow();
      });
    });
  });

  describe('Edge cases', () => {
    it('should handle very small files', () => {
      const buffer = Buffer.from('a'); // 1 byte

      expect(() => {
        validator.validateFileUpload(buffer, 'text/plain', 'tiny.txt');
      }).not.toThrow();
    });

    it('should handle binary data', () => {
      const buffer = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);

      expect(() => {
        validator.validateFileUpload(buffer, 'application/pdf', 'binary.pdf');
      }).not.toThrow();
    });

    it('should handle unicode filenames', () => {
      const buffer = Buffer.from('test');
      const unicodeFilenames = ['файл.txt', '文件.pdf', 'αρχείο.jpg', '📄file.png'];

      unicodeFilenames.forEach(filename => {
        expect(() => {
          validator.validateFileUpload(buffer, 'text/plain', filename);
        }).not.toThrow();
      });
    });

    it('should handle very long filenames', () => {
      const buffer = Buffer.from('test');
      const longFilename = 'a'.repeat(200) + '.txt';

      expect(() => {
        validator.validateFileUpload(buffer, 'text/plain', longFilename);
      }).not.toThrow();
    });
  });
});
