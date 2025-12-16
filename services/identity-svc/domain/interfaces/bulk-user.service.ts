import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

type UserInput = {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phoneNumber?: string;
  roles?: string[];
  groups?: string[];
  rowNumber?: number;
};

type BulkUploadError = {
  type:
    | 'SCHEMA_ERROR'
    | 'DUPLICATE_IN_PAYLOAD'
    | 'EMAIL_ALREADY_EXISTS'
    | 'USERNAME_ALREADY_EXISTS'
    | 'ROLE_NOT_FOUND'
    | 'GROUP_NOT_FOUND'
    | 'USER_CREATION_FAILED';
  message: string;
  rowNumber?: number;
};

type BulkUserUploadResponse = {
  totalProcessed: number;
  successCount: number;
  errorCount: number;
  results: {
    success: boolean;
    rowNumber: number;
  }[];
  errors: BulkUploadError[];
  rows?: UserInput[];
};
export interface IBulkUserService {
  validateBulkUsers(request: UserInput[], tenantId: UUID, principal: Principal): Promise<BulkUserUploadResponse>;
}
