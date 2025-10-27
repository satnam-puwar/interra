import { describe, it, expect, beforeEach } from 'vitest';
import { FileValidationService } from './file-validator';
import { BadValueError } from '@intterra/errors';

describe('FileValidationService', () => {
  let service: FileValidationService;

  beforeEach(() => {
    service = new FileValidationService();
  });

  describe('validateFile - PDF files', () => {
    it('should validate PDF files with valid signature', async () => {
      const buffer = Buffer.from('%PDF-1.4\ncontent', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.pdf',
          mimetype: 'application/pdf',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should reject PDF without valid signature', async () => {
      const buffer = Buffer.from('Not a PDF', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'fake.pdf',
          mimetype: 'application/pdf',
          size: buffer.length,
        }),
      ).rejects.toThrow("File content does not match declared type 'application/pdf'");
    });
  });

  describe('validateFile - JPEG files', () => {
    it('should validate JPEG files with valid signature', async () => {
      const buffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.jpg',
          mimetype: 'image/jpeg',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should reject JPEG without valid signature', async () => {
      const buffer = Buffer.from('Not a JPEG', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'fake.jpg',
          mimetype: 'image/jpeg',
          size: buffer.length,
        }),
      ).rejects.toThrow("File content does not match declared type 'image/jpeg'");
    });
  });

  describe('validateFile - PNG files', () => {
    it('should validate PNG files with valid signature', async () => {
      const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.png',
          mimetype: 'image/png',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should reject PNG without valid signature', async () => {
      const buffer = Buffer.from('Not a PNG', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'fake.png',
          mimetype: 'image/png',
          size: buffer.length,
        }),
      ).rejects.toThrow("File content does not match declared type 'image/png'");
    });
  });

  describe('validateFile - GIF files', () => {
    it('should validate GIF87a files', async () => {
      const buffer = Buffer.from('GIF87a', 'ascii');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.gif',
          mimetype: 'image/gif',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should validate GIF89a files', async () => {
      const buffer = Buffer.from('GIF89a', 'ascii');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.gif',
          mimetype: 'image/gif',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should reject GIF with invalid version', async () => {
      const buffer = Buffer.from('GIF90a', 'ascii');
      await expect(
        service.validateFile({
          buffer,
          filename: 'fake.gif',
          mimetype: 'image/gif',
          size: buffer.length,
        }),
      ).rejects.toThrow("File content does not match declared type 'image/gif'");
    });
  });

  describe('validateFile - ZIP files', () => {
    it('should validate ZIP files with valid signature', async () => {
      const buffer = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.zip',
          mimetype: 'application/zip',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should reject ZIP without valid signature', async () => {
      const buffer = Buffer.from('Not a ZIP', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'fake.zip',
          mimetype: 'application/zip',
          size: buffer.length,
        }),
      ).rejects.toThrow("File content does not match declared type 'application/zip'");
    });
  });

  describe('validateFile - Office documents', () => {
    it('should validate DOCX files', async () => {
      const buffer = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.docx',
          mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should validate XLSX files', async () => {
      const buffer = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.xlsx',
          mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('validateFile - Text files', () => {
    it('should validate plain text files', async () => {
      const buffer = Buffer.from('text content', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.txt',
          mimetype: 'text/plain',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should validate CSV files', async () => {
      const buffer = Buffer.from('col1,col2\nval1,val2', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.csv',
          mimetype: 'text/csv',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should validate JSON files', async () => {
      const buffer = Buffer.from('{"key":"value"}', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.json',
          mimetype: 'application/json',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should validate XML files', async () => {
      const buffer = Buffer.from('<?xml version="1.0"?>', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test.xml',
          mimetype: 'application/xml',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('validateFileSize', () => {
    it('should reject empty files', async () => {
      const buffer = Buffer.alloc(0);
      await expect(
        service.validateFile({
          buffer,
          filename: 'empty.txt',
          mimetype: 'text/plain',
          size: buffer.length,
        }),
      ).rejects.toThrow('File is empty');
    });

    it('should reject files over 100MB', async () => {
      const buffer = Buffer.alloc(104857601);
      await expect(
        service.validateFile({
          buffer,
          filename: 'huge.txt',
          mimetype: 'text/plain',
          size: buffer.length,
        }),
      ).rejects.toThrow(
        'File size 104857601 bytes exceeds maximum allowed size of 104857600 bytes',
      );
    });

    it('should accept files at exactly 100MB', async () => {
      const buffer = Buffer.alloc(104857600);
      buffer.write('test', 0, 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'max.txt',
          mimetype: 'text/plain',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });

    it('should accept 1-byte files', async () => {
      const buffer = Buffer.from('x', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'tiny.txt',
          mimetype: 'text/plain',
          size: buffer.length,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('validateFileType', () => {
    it('should reject disallowed mime types', async () => {
      const buffer = Buffer.from('content', 'utf-8');

      await expect(
        service.validateFile({
          buffer,
          filename: 'test.exe',
          mimetype: 'application/x-msdownload',
          size: buffer.length,
        }),
      ).rejects.toThrow(BadValueError);

      await expect(
        service.validateFile({
          buffer,
          filename: 'test.sh',
          mimetype: 'application/x-sh',
          size: buffer.length,
        }),
      ).rejects.toThrow(BadValueError);

      await expect(
        service.validateFile({
          buffer,
          filename: 'test.html',
          mimetype: 'text/html',
          size: buffer.length,
        }),
      ).rejects.toThrow(BadValueError);
    });

    it('should reject undefined mime type', async () => {
      const buffer = Buffer.from('content', 'utf-8');
      await expect(
        service.validateFile({
          buffer,
          filename: 'test',
          mimetype: undefined as unknown as string,
          size: buffer.length,
        }),
      ).rejects.toThrow(BadValueError);
    });
  });

  describe('Private method tests', () => {
    it('getMaxFileSize should return 100MB', async () => {
      // eslint-disable-next-line @typescript-eslint/dot-notation
      const maxSize = await service['getMaxFileSize']('application/pdf');
      expect(maxSize).toBe(104857600);
    });

    it('isFileTypeAllowed should return true for allowed types', async () => {
      const allowedFileTypes: Record<string, string> = {
        'application/pdf': 'test.pdf',
        'image/jpeg': 'test.jpeg',
        'image/png': 'test.png',
        'image/gif': 'test.gif',
        'application/zip': 'test.zip',
        'text/plain': 'test.txt',
        'text/csv': 'test.csv',
        'application/json': 'test.json',
        'application/xml': 'test.xml',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'test.docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'test.xlsx',
      };

      for (const [contentType, fileName] of Object.entries(allowedFileTypes)) {
        // eslint-disable-next-line @typescript-eslint/dot-notation
        expect(await service['isFileTypeAllowed'](contentType, fileName)).toBe(true);
      }
    });

    it('isFileTypeAllowed should return false for disallowed types', async () => {
      const disallowedFileTypes: Record<string, string> = {
        'application/x-msdownload': 'test.exe',
        'application/x-sh': 'test.sh',
        'text/html': 'test.html',
      };

      for (const [contentType, fileName] of Object.entries(disallowedFileTypes)) {
        // eslint-disable-next-line @typescript-eslint/dot-notation
        expect(await service['isFileTypeAllowed'](contentType, fileName)).toBe(false);
      }
    });
  });
});
