export interface BulkUserInput {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phoneNumber?: string;
  roles?: string[];
  groups?: string[];
  rowNumber?: number;
}

export interface BulkUploadErrorDTO {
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
}

export interface BulkUserUploadResponseDTO {
  totalProcessed: number;
  successCount: number;
  errorCount: number;
  results: {
    success: boolean;
    rowNumber: number;
  }[];
  errors: BulkUploadErrorDTO[];
  rows?: BulkUserInput[];
}
