/**
 * Extract Activities - ETL Service
 *
 * Implemented by: etl-svc
 * Task Queue: etl-task-queue
 *
 * Extracts raw data from external sources (databases, APIs, ESRI, file locations)
 */

// Activity names
export const FETCH_FROM_DATABASE_ACTIVITY = 'etl.fetchFromDatabase';
export const FETCH_FROM_WEB_SERVICE_ACTIVITY = 'etl.fetchFromWebService';
export const FETCH_FROM_ESRI_SERVICE_ACTIVITY = 'etl.fetchFromESRIService';
export const FETCH_FROM_FILE_LOCATION_ACTIVITY = 'etl.fetchFromFileLocation';

// ============================================================================
// Database Fetch Activity
// ============================================================================

export interface DatabaseFetchConfig {
  dbType: 'postgresql' | 'mysql' | 'mssql' | 'oracle';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string; // Should be decrypted before passing to this activity
  query?: string;
  storedProcedure?: string;
  schema?: string;
  ssl?: boolean;
}

export interface DatabaseFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}

// ============================================================================
// Web Service Fetch Activity
// ============================================================================

export interface WebServiceFetchConfig {
  endpointUrl: string;
  serviceType: 'soap' | 'rest';
  authMethod: 'none' | 'basic' | 'bearer' | 'apiKey';
  credentials?: {
    username?: string;
    password?: string;
    token?: string;
    apiKey?: string;
    apiKeyHeader?: string;
  };
  queryParams?: Record<string, string>;
  requestBody?: string;
}

export interface WebServiceFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}

// ============================================================================
// ESRI Service Fetch Activity
// ============================================================================

export interface ESRIServiceFetchConfig {
  endpointUrl: string;
  authMethod: 'none' | 'token' | 'oauth';
  credentials?: {
    username?: string;
    password?: string;
    clientId?: string;
    clientSecret?: string;
  };
  queryParams?: Record<string, string>;
  pagingConfig?: {
    pageSize: number;
    maxPages?: number;
  };
}

export interface ESRIServiceFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}

// ============================================================================
// File Location Fetch Activity
// ============================================================================

export interface FileLocationFetchConfig {
  locationType: 'sftp' | 's3' | 'azure_storage';
  host?: string;
  path: string;
  credentials: {
    username?: string;
    password?: string;
    privateKey?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    region?: string;
    bucket?: string;
    connectionString?: string;
    containerName?: string;
  };
  fileNamingPattern: string;
}

export interface FileLocationFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  filesProcessed: string[];
  error?: string;
}
