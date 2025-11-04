/**
 * Type definitions for Azure Cosmos DB operations and errors
 * Provides proper typing for Cosmos DB client operations and error handling
 */

/**
 * Cosmos DB error structure
 */
export interface CosmosError extends Error {
  code?: number;
  substatus?: number | string;
  headers?: Record<string, unknown>;
  requestCharge?: number;
  activityId?: string;
  retryAfterInMs?: number;
}

/**
 * Cosmos DB resource types
 */
export interface CosmosResource {
  id: string;
  _etag?: string;
  _ts?: number;
  _rid?: string;
  _self?: string;
}

/**
 * Cosmos DB operation result
 */
export interface CosmosOperationResult<T = CosmosResource> {
  resource: T;
  requestCharge?: number;
  activityId?: string;
  etag?: string;
  lastModified?: Date;
}

/**
 * Cosmos DB query result
 */
export interface CosmosQueryResult<T = CosmosResource> {
  resources: T[];
  requestCharge?: number;
  activityId?: string;
  continuationToken?: string;
  hasMoreResults?: boolean;
}

/**
 * Cosmos DB container operations interface
 */
export interface CosmosContainerOperations<T extends CosmosResource = CosmosResource> {
  create(item: T): Promise<CosmosOperationResult<T>>;
  read(id: string, partitionKey: string | number): Promise<CosmosOperationResult<T>>;
  replace(id: string, item: T, partitionKey: string | number): Promise<CosmosOperationResult<T>>;
  delete(id: string, partitionKey: string | number): Promise<void>;
  readCrossPartition(id: string, partitionKey?: string | number): Promise<CosmosOperationResult<T>>;
  replaceCrossPartition(
    id: string,
    item: T,
    partitionKey?: string | number,
  ): Promise<CosmosOperationResult<T>>;
  deleteCrossPartition(id: string, partitionKey?: string | number): Promise<void>;
  query<TQuery = T>(query: CosmosQueryOptions): Promise<CosmosQueryResult<TQuery>>;
}

/**
 * Cosmos DB query options
 */
export interface CosmosQueryOptions {
  query: string;
  parameters?: Array<{ name: string; value: unknown }>;
  partitionKey?: string | number;
  maxItemCount?: number;
  continuationToken?: string;
  enableCrossPartitionQuery?: boolean;
}

/**
 * Cosmos DB database operations interface
 */
export interface CosmosDatabaseOperations {
  container<T extends CosmosResource = CosmosResource>(name: string): CosmosContainerOperations<T>;
  read(): Promise<CosmosOperationResult<CosmosResource>>;
}

/**
 * Cosmos DB client interface
 */
export interface CosmosClientInterface {
  database(name: string): CosmosDatabaseOperations;
  databases: {
    createIfNotExists(spec: CosmosDatabaseSpec): Promise<CosmosOperationResult<CosmosResource>>;
  };
}

/**
 * Cosmos DB database specification
 */
export interface CosmosDatabaseSpec {
  id: string;
  throughput?: number;
  maxThroughput?: number;
  autoUpgradePolicy?: {
    throughputPolicy: {
      incrementPercent: number;
    };
  };
}

/**
 * Cosmos DB container specification
 */
export interface CosmosContainerSpec {
  id: string;
  partitionKey: {
    paths: string[];
    kind: 'Hash' | 'Range';
  };
  indexingPolicy?: {
    automatic: boolean;
    indexingMode: 'consistent' | 'lazy' | 'none';
    includedPaths?: Array<{ path: string }>;
    excludedPaths?: Array<{ path: string }>;
  };
  throughput?: number;
  maxThroughput?: number;
}

/**
 * Cosmos DB error codes
 */
export enum CosmosErrorCode {
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  NotFound = 404,
  Conflict = 409,
  PreconditionFailed = 412,
  RequestEntityTooLarge = 413,
  TooManyRequests = 429,
  InternalServerError = 500,
  ServiceUnavailable = 503,
}

/**
 * Cosmos DB substatus codes
 */
export enum CosmosSubStatus {
  AccountThroughputLimit = 1028,
  DatabaseThroughputLimit = 1029,
  ContainerThroughputLimit = 1030,
}

/**
 * Helper function to check if an error is a Cosmos DB error
 */
export function isCosmosError(error: unknown): error is CosmosError {
  const cosmosErr = error as CosmosError;
  return (
    error instanceof Error &&
    typeof cosmosErr.code === 'number' &&
    (typeof cosmosErr.substatus === 'number' ||
      typeof cosmosErr.substatus === 'string' ||
      typeof cosmosErr.substatus === 'undefined')
  );
}

/**
 * Helper function to check if a Cosmos error is a throughput limit error
 */
export function isThroughputLimitError(error: CosmosError): boolean {
  return (
    error.code === CosmosErrorCode.BadRequest &&
    (error.substatus === CosmosSubStatus.AccountThroughputLimit ||
      error.substatus === CosmosSubStatus.DatabaseThroughputLimit ||
      error.substatus === CosmosSubStatus.ContainerThroughputLimit)
  );
}

/**
 * Helper function to extract substatus from Cosmos error
 */
export function getCosmosSubStatus(error: CosmosError): number | string | undefined {
  if (typeof error.substatus === 'number' || typeof error.substatus === 'string') {
    return error.substatus;
  }
  const headerSub = error.headers?.['x-ms-substatus'];
  if (typeof headerSub === 'number' || typeof headerSub === 'string') {
    return headerSub;
  }
  return undefined;
}
