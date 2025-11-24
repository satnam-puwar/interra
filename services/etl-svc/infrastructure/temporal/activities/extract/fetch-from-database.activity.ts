import { Context } from '@temporalio/activity';
import * as pg from 'pg';

/**
 * Database connection configuration
 * Maps to integration profile's dbConfig field
 */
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

/**
 * Validate database configuration
 */
function validateConfig(config: DatabaseFetchConfig): void {
  if (!config.query && !config.storedProcedure) {
    throw new Error('Either query or storedProcedure must be provided');
  }

  if (config.query && config.storedProcedure) {
    throw new Error('Only one of query or storedProcedure should be provided');
  }
}

/**
 * Fetch data from PostgreSQL database
 */
async function fetchFromPostgreSQL(config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
  const client = new pg.Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.username,
    password: config.password,
    ssl: config.ssl ? { rejectUnauthorized: false } : false,
    // Set connection timeout
    connectionTimeoutMillis: 10000,
    // Set query timeout
    query_timeout: 300000, // 5 minutes
  });

  try {
    // Connect to database
    await client.connect();

    // Execute query or stored procedure
    let result: pg.QueryResult;

    if (config.query) {
      // Execute SQL query
      result = await client.query(config.query);
    } else if (config.storedProcedure) {
      // Execute stored procedure
      // For PostgreSQL, stored procedures are called using SELECT or CALL
      const procQuery = config.storedProcedure.toLowerCase().startsWith('call ')
        ? config.storedProcedure
        : `SELECT * FROM ${config.schema ? `${config.schema}.` : ''}${config.storedProcedure}()`;

      result = await client.query(procQuery);
    } else {
      throw new Error('Neither query nor storedProcedure was provided');
    }

    // Return rows as records
    return result.rows as Record<string, unknown>[];
  } finally {
    // Always close the connection
    await client.end();
  }
}

/**
 * Fetch data from MySQL database
 * @throws Error with message indicating MySQL is not yet supported
 */
async function fetchFromMySQL(_config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
  throw new Error(
    'MySQL support is not yet implemented. Please install mysql2 package and implement fetchFromMySQL function.',
  );
}

/**
 * Fetch data from Microsoft SQL Server database
 * @throws Error with message indicating MSSQL is not yet supported
 */
async function fetchFromMSSQL(_config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
  throw new Error(
    'MSSQL support is not yet implemented. Please install tedious package and implement fetchFromMSSQL function.',
  );
}

/**
 * Fetch data from Oracle database
 * @throws Error with message indicating Oracle is not yet supported
 */
async function fetchFromOracle(_config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
  throw new Error(
    'Oracle support is not yet implemented. Please install oracledb package and implement fetchFromOracle function.',
  );
}

/**
 * Fetch data from database based on database type
 */
async function fetchDatabaseData(config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
  switch (config.dbType) {
    case 'postgresql':
      return fetchFromPostgreSQL(config);
    case 'mysql':
      return fetchFromMySQL(config);
    case 'mssql':
      return fetchFromMSSQL(config);
    case 'oracle':
      return fetchFromOracle(config);
    default:
      throw new Error(`Unsupported database type: ${config.dbType}`);
  }
}

/**
 * Helper: Create success result
 */
const createSuccessResult = (data: Record<string, unknown>[]): DatabaseFetchResult => ({
  success: true,
  data,
  recordCount: data.length,
});

/**
 * Helper: Create error result
 */
const createErrorResult = (error: unknown): DatabaseFetchResult => ({
  success: false,
  data: [],
  recordCount: 0,
  error: error instanceof Error ? error.message : 'Unknown database error',
});

/**
 * Temporal Activity: Fetch data from external database
 *
 * This activity connects to an external database and fetches data using either:
 * - SQL query
 * - Stored procedure call
 *
 * The database configuration should come from an integration profile's dbConfig field,
 * with the password already decrypted.
 *
 * Currently supported databases:
 * - PostgreSQL (fully implemented)
 * - MySQL (planned - requires mysql2 package)
 * - MSSQL (planned - requires tedious package)
 * - Oracle (planned - requires oracledb package)
 *
 * @param config Database connection configuration with decrypted credentials
 * @returns DatabaseFetchResult with success status, data, and error information
 */
export async function fetchFromDatabase(config: DatabaseFetchConfig): Promise<DatabaseFetchResult> {
  const context = Context.current();
  context.log.info('Fetching data from database', {
    dbType: config.dbType,
    host: config.host,
    database: config.database,
    hasQuery: !!config.query,
    hasStoredProcedure: !!config.storedProcedure,
    schema: config.schema,
    ssl: config.ssl,
  });

  try {
    // Validate configuration
    validateConfig(config);

    // Fetch data from database
    const data = await fetchDatabaseData(config);

    context.log.info('Successfully fetched data from database', { recordCount: data.length });
    return createSuccessResult(data);
  } catch (error) {
    context.log.error('Failed to fetch data from database', {
      error: error instanceof Error ? error.message : error,
      dbType: config.dbType,
      host: config.host,
      database: config.database,
      query: config.query?.substring(0, 100),
      storedProcedure: config.storedProcedure,
      schema: config.schema,
      stack: error instanceof Error ? error.stack : undefined,
    });
    return createErrorResult(error);
  }
}
