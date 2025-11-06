import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IFileValidationService {
  validateFile(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void>;
}
