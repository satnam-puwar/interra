import { BadValueError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IFileValidationService } from '@domain/interfaces';

export class FileValidationService implements IFileValidationService {
  private readonly defaultMaxFileSize = 104857600; // 100MB
  private readonly defaultAllowedTypes = [
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'text/plain',
    'text/csv',
    'application/octet-stream',
    'application/json',
    'application/xml',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
  ];

  async validateFile(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void> {
    // Validate file size
    await this.validateFileSize(request);

    // Validate file type
    await this.validateFileType(request);

    // Validate file content matches declared type (basic check)
    await FileValidationService.validateFileContent(request);
  }

  private async validateFileSize(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void> {
    const maxSize = await this.getMaxFileSize(request.mimetype, request.tenantId);

    if (request.size > maxSize) {
      throw new BadValueError(
        `File size ${request.size} bytes exceeds maximum allowed size of ${maxSize} bytes`,
      );
    }

    if (request.size === 0) {
      throw new BadValueError('File is empty');
    }
  }

  private async validateFileType(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void> {
    const isAllowed = await this.isFileTypeAllowed(request.mimetype, request.tenantId);

    if (!isAllowed) {
      throw new BadValueError(
        `File type '${
          request.mimetype
        }' is not allowed. Allowed types: ${this.defaultAllowedTypes.join(', ')}`,
      );
    }
  }

  private static async validateFileContent(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void> {
    // Basic file signature validation
    // For production, use file-type library to detect actual file type from content

    // Check for common file signatures
    const fileSignatures: Record<string, Buffer[]> = {
      'application/pdf': [Buffer.from([0x25, 0x50, 0x44, 0x46])], // %PDF
      'image/jpeg': [
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        Buffer.from([0xff, 0xd8, 0xff, 0xe1]),
        Buffer.from([0xff, 0xd8, 0xff, 0xe2]),
      ], // JPEG
      'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47])], // PNG
      'image/gif': [
        Buffer.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]),
        Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      ], // GIF
      'application/zip': [Buffer.from([0x50, 0x4b, 0x03, 0x04])], // ZIP
    };

    const signatures = fileSignatures[request.mimetype];
    if (signatures !== undefined && request.buffer.length >= 4) {
      const matchesSignature = signatures.some(sig => {
        return request.buffer.subarray(0, sig.length).equals(sig);
      });

      if (
        !matchesSignature &&
        request.mimetype !== 'text/plain' &&
        request.mimetype !== 'application/json'
      ) {
        throw new BadValueError(`File content does not match declared type '${request.mimetype}'`);
      }
    }

    // TODO - Implement more thorough per-tenant content validation if needed
    return Promise.resolve();
  }

  private async getMaxFileSize(_contentType: string, _tenantId?: UUID): Promise<number> {
    // For now, return default size
    // In production, query the allowed_file_types table for tenant-specific limits
    return Promise.resolve(this.defaultMaxFileSize);
  }

  private async isFileTypeAllowed(contentType: string, _tenantId?: UUID): Promise<boolean> {
    // For now, use default allowed types
    // In production, query the allowed_file_types table for tenant-specific configuration
    return Promise.resolve(this.defaultAllowedTypes.includes(contentType));
  }
}
