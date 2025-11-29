export interface BulkUserInput {
  rowNumber?: number;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phoneNumber?: string;
  roles: string[];
  groups: string[];
}

export interface UserCreationResultDTO {
  success: boolean;
  user?: {
    id: string;
    email: string;
    username: string;
    firstName: string;
    lastName: string;
  };
  error?: string;
  rowNumber: number;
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
  results: UserCreationResultDTO[];
  errors: BulkUploadErrorDTO[];
  normalizedRows?: NormalizedUserRow[];
}

export interface NormalizedUserRow extends BulkUserInput {
  emailLower: string;
  usernameNorm: string;
  rowIndex: number;
}
