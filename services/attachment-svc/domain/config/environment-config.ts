/**
 * Environment configuration module for Attachment Service.
 * Consolidates all environment variable access into a single testable module.
 */

export interface EnvironmentConfig {
  // Server Configuration
  port: number;
  nodeEnv: string;

  // Database Configuration
  pgConnectionString: string;

  // JWT Configuration
  jwtSecret: string;

  // Azure Blob Storage Configuration
  azureStorageAccountName?: string;
  azureStorageContainerName: string;
  azureStorageConnectionString?: string | undefined;
  azureStorageUseMock: boolean;

  // Authorization Configuration
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string | undefined;

  // File Upload Configuration
  maxFileSize: number;
  allowedFileTypes: string[];
  allowedFileExtensions: string[];

  // Download URL Configuration
  defaultDownloadUrlExpiry: number;
  maxDownloadUrlExpiry: number;

  // CORS Configuration
  allowedOrigins: string[];

  // Logging
  logLevel: string;
}
