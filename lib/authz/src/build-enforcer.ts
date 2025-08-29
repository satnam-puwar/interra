import { ConfigurationError } from '@intterra/errors';
import type { Enforcer } from 'casbin';
import { newEnforcer } from 'casbin';
import { BasicAdapter } from 'casbin-basic-adapter';
import path from 'node:path';
import { Client } from 'pg';
import type { EnforcerDriver } from './authorization-service.types';

/**
 * Options for configuring the enforcer.
 *
 * @property modelPath - The file system path to the authorization model definition.
 */
export interface EnforcerOptions {
  modelPath: string;
}

/**
 * Options for configuring a PostgreSQL-based enforcer.
 *
 * @extends EnforcerOptions
 * @property client - The PostgreSQL client instance used for database operations.
 * @property tableName - The name of the table where authorization data is stored.
 */
export interface PGEnforcerOptions extends EnforcerOptions {
  client: Client;
  tableName: string;
}

/**
 * Options for configuring a CSV-based enforcer.
 *
 * @remarks
 * Extends the base `EnforcerOptions` interface to include an optional
 * `policyPath` property, which specifies the path to the policy file.
 *
 * @property policyPath - Optional file path to the CSV policy definition.
 */
export interface CSVEnforcerOptions extends EnforcerOptions {
  policyPath?: string;
}

/**
 * Retrieves the default options for initializing a Casbin enforcer.
 *
 * This function determines the model configuration file path for the enforcer.
 * It first checks the `CASBIN_ENFORCER_MODEL_PATH` environment variable:
 * - If set and non-empty, it uses the specified path (resolving to absolute if necessary).
 * - Otherwise, it defaults to a standard model configuration file located at
 *   `../config/model.conf` relative to the current file.
 *
 * @returns {EnforcerOptions} The options object containing the resolved `modelPath`.
 */
export function getDefaultEnforcerOptions(): EnforcerOptions {
  const modelEnv = process.env.CASBIN_ENFORCER_MODEL_PATH;
  let modelPath: string;
  if (typeof modelEnv === 'string' && modelEnv.trim() !== '') {
    modelPath = path.isAbsolute(modelEnv) ? modelEnv : path.resolve(process.cwd(), modelEnv);
  } else {
    modelPath = path.resolve(__dirname, '../config/model.conf');
  }

  return {
    modelPath,
  };
}

/**
 * Returns the default options for a PostgreSQL-based Casbin enforcer.
 *
 * If a `Client` instance is not provided, this function will attempt to create one using
 * the `CASBIN_PG_CONNECTION_STRING` environment variable. If the environment variable is not set,
 * an error is thrown.
 *
 * The returned options object includes:
 * - Default CSV enforcer options.
 * - The PostgreSQL client instance.
 * - The table name for Casbin policies, which defaults to `'casbin_policies'` but can be overridden
 *   by the `CASBIN_TABLE_NAME` environment variable.
 *
 * @param client - Optional. An existing PostgreSQL `Client` instance to use.
 * @returns The options object for configuring a PostgreSQL Casbin enforcer.
 * @throws {ConfigurationError} If no client is provided and the `CASBIN_PG_CONNECTION_STRING` environment variable is not set.
 */
export function getDefaultPGEnforcerOptions(client?: Client): PGEnforcerOptions {
  if (client === undefined || client === null) {
    const pgConnection = process.env.CASBIN_PG_CONNECTION_STRING;
    if (pgConnection == null || pgConnection.trim() === '') {
      throw new ConfigurationError('CASBIN_PG_CONNECTION_STRING environment variable is not set');
    }

    client = new Client({
      connectionString: pgConnection,
    });
  }

  return {
    ...getDefaultCSVEnforcerOptions(),
    client,
    tableName: process.env.CASBIN_TABLE_NAME ?? 'casbin_policies',
  };
}

/**
 * Retrieves the default options for a CSV-based Casbin enforcer.
 *
 * This function determines the policy file path for the enforcer by checking the
 * `CASBIN_ENFORCER_POLICY_PATH` environment variable. If the environment variable is set and non-empty,
 * it resolves the path (relative to the current working directory if not absolute).
 * Otherwise, it defaults to a policy file located at `../config/policy.csv` relative to the current file.
 *
 * The returned options object includes the resolved `policyPath` and any additional default enforcer options.
 *
 * @returns {CSVEnforcerOptions} The default options for initializing a CSV-based Casbin enforcer.
 */
export function getDefaultCSVEnforcerOptions(): CSVEnforcerOptions {
  let policyPath: string;
  const policyEnv = process.env.CASBIN_ENFORCER_POLICY_PATH;
  if (typeof policyEnv === 'string' && policyEnv.trim() !== '') {
    policyPath = path.isAbsolute(policyEnv) ? policyEnv : path.resolve(process.cwd(), policyEnv);
  } else {
    policyPath = path.resolve(__dirname, '../config/policy.csv');
  }

  return {
    ...getDefaultEnforcerOptions(),
    policyPath: policyPath,
  };
}

const enforcerPromiseMap: Map<string, Promise<Enforcer>> = new Map();

/**
 * Generates a unique cache key for an enforcer instance based on the provided driver and options.
 *
 * - For the 'pg' driver, the key includes the database host, port, database name, and table name.
 * - For the 'csv' driver, the key includes the model and policy file paths.
 *
 * Throws a `ConfigurationError` if the provided options are invalid for the specified driver,
 * or if an unknown driver is provided.
 *
 * @param driver - The type of enforcer driver ('pg' or 'csv').
 * @param options - The configuration options for the enforcer, specific to the driver type.
 * @returns A string representing the unique cache key for the enforcer instance.
 * @throws {ConfigurationError} If the options are invalid or the driver is unknown.
 */
function getEnforcerCacheKey(
  driver: EnforcerDriver,
  options: PGEnforcerOptions | CSVEnforcerOptions,
): string {
  driver ??= 'csv';

  switch (driver) {
    case 'pg':
      if (
        typeof (options as PGEnforcerOptions).client === 'object' &&
        typeof (options as PGEnforcerOptions).tableName === 'string'
      ) {
        // Include connection string and table name in key for pg
        const { host, port, database } = (options as PGEnforcerOptions).client;
        const { tableName } = options as PGEnforcerOptions;
        return `pg:${host}:${port}:${database}:${tableName}`;
      }
      throw new ConfigurationError('Invalid Postgres enforcer options');

    case 'csv':
      if (
        typeof (options as CSVEnforcerOptions).modelPath === 'string' &&
        typeof (options as CSVEnforcerOptions).policyPath === 'string'
      ) {
        return `csv:${(options as CSVEnforcerOptions).modelPath}:${
          (options as CSVEnforcerOptions).policyPath
        }`;
      }
      throw new ConfigurationError('Invalid CSV enforcer options');

    default: {
      throw new ConfigurationError(`Unknown driver provided: ${String(driver)}`);
    }
  }
}

/**
 * Builds and returns a Casbin enforcer instance based on the specified driver and options.
 * Utilizes a cache to ensure that only one enforcer is created per unique configuration.
 *
 * @param driver - The type of enforcer driver to use ('csv' or 'pg').
 * @param options - The configuration options for the enforcer, which vary depending on the driver:
 *   - For 'csv': {@link CSVEnforcerOptions}
 *   - For 'pg': {@link PGEnforcerOptions}
 * @returns A promise that resolves to an {@link Enforcer} instance.
 * @throws {ConfigurationError} If an unknown driver is provided.
 */
export async function buildEnforcer(
  driver: EnforcerDriver,
  options: PGEnforcerOptions | CSVEnforcerOptions,
): Promise<Enforcer> {
  const cacheKey = getEnforcerCacheKey(driver, options);
  if (enforcerPromiseMap.has(cacheKey)) {
    return enforcerPromiseMap.get(cacheKey)!;
  }

  enforcerPromiseMap.set(
    cacheKey,
    (async (): Promise<Enforcer> => {
      switch (driver) {
        case 'csv': {
          const { modelPath, policyPath } = options as CSVEnforcerOptions;
          return newEnforcer(modelPath, policyPath);
        }
        case 'pg': {
          const { modelPath, client, tableName } = options as PGEnforcerOptions;
          const adapter = await BasicAdapter.newAdapter('pg', client, tableName);
          return await newEnforcer(modelPath, adapter);
        }
        default:
          throw new ConfigurationError(`Unknown driver provided: ${String(driver)}`);
      }
    })(),
  );

  return enforcerPromiseMap.get(cacheKey)!;
}
