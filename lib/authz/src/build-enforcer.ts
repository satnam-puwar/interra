import { RedisWatcher } from '@casbin/redis-watcher';
import { ConfigurationError } from '@intterra/errors';
import type { Enforcer } from 'casbin';
import { newEnforcer } from 'casbin';
import { BasicAdapter } from 'casbin-basic-adapter';
import path from 'node:path';
import { Client } from 'pg';
import type { EnforcerDriver } from './authorization-service.types';

/**
 * Creates (and memoizes) a Casbin enforcer backed by Postgres via basic-adapter.
 * Optionally, if the environment variable `CASBIN_REDIS` is set, then a
 * Redis watcher will be added to the enforcer to allow multiple applications to stay
 * notified of policy updates.
 */
const enforcerPromiseMap: Map<string, Promise<Enforcer>> = new Map();

function getEnforcerCacheKey(driver?: EnforcerDriver | string): string {
  driver ??= 'csv';
  if (driver === 'pg') {
    // Include connection string and table name in key for pg
    return `pg:${process.env.CASBIN_PG_CONNECTION_STRING ?? ''}:${
      process.env.CASBIN_TABLE_NAME ?? 'casbin_policies'
    }`;
  }
  if (driver === 'csv') {
    // Include policy path in key for csv
    return `csv:${process.env.CASBIN_ENFORCER_POLICY_PATH ?? ''}`;
  }
  return String(driver);
}

export async function buildEnforcer(driver?: EnforcerDriver | string): Promise<Enforcer> {
  const cacheKey = getEnforcerCacheKey(driver);
  if (!enforcerPromiseMap.has(cacheKey)) {
    enforcerPromiseMap.set(
      cacheKey,
      (async (): Promise<Enforcer> => {
        driver ??= 'csv';

        // Load the model .conf file
        const modelEnv = process.env.CASBIN_ENFORCER_MODEL_PATH;
        let modelPath: string;
        if (typeof modelEnv === 'string' && modelEnv.trim() !== '') {
          modelPath = path.isAbsolute(modelEnv) ? modelEnv : path.resolve(process.cwd(), modelEnv);
        } else {
          modelPath = path.resolve(__dirname, '../config/model.conf');
        }

        let enforcer: Enforcer;

        if (driver === 'pg') {
          // Use Postgres adapter
          const pgConnection = process.env.CASBIN_PG_CONNECTION_STRING;
          if (pgConnection == null || pgConnection.trim() === '') {
            throw new Error('CASBIN_PG_CONNECTION_STRING environment variable is not set');
          }

          // You can also use a connection string if you prefer.
          const client = new Client({
            connectionString: pgConnection,
          });

          // Create the BasicAdapter for 'pg'. By default it uses/creates a table named "casbin_rule".
          const tableName = process.env.CASBIN_TABLE_NAME ?? 'casbin_policies';
          const adapter = await BasicAdapter.newAdapter('pg', client, tableName);

          // Initialize the enforcer with your model and the adapter.
          enforcer = await newEnforcer(modelPath, adapter);
        } else if (driver === 'csv') {
          // Load the csv file
          const policyEnv = process.env.CASBIN_ENFORCER_POLICY_PATH;
          let policyPath: string;
          if (typeof policyEnv === 'string' && policyEnv.trim() !== '') {
            policyPath = path.isAbsolute(policyEnv)
              ? policyEnv
              : path.resolve(process.cwd(), policyEnv);
          } else {
            policyPath = path.resolve(__dirname, '../config/policy.csv');
          }

          // Initialize the enforcer with your model and the adapter.
          enforcer = await newEnforcer(modelPath, policyPath);
        } else {
          throw new ConfigurationError(`Unknown driver provided: ${driver}`);
        }

        await addWatcherToEnforcer(enforcer);

        return enforcer;
      })(),
    );
  }
  return enforcerPromiseMap.get(cacheKey)!;
}

/**
 * Adds a Redis watcher to the provided Casbin enforcer if the `CASBIN_REDIS` environment variable is set.
 * The watcher listens for policy changes and triggers a callback to reload policies when changes are detected.
 *
 * @param enforcer - The Casbin enforcer instance to which the watcher will be added.
 * @param loadPolicyCallback - Optional callback function to execute when a policy change is detected.
 *   If not provided, a default callback that reloads the enforcer's policies will be used.
 * @returns A promise that resolves when the watcher has been added and the callback set, or immediately if no watcher is added.
 */
export async function addWatcherToEnforcer(
  enforcer: Enforcer,
  loadPolicyCallback?: (e: Enforcer) => Promise<void>,
): Promise<void> {
  const watcherConnectionEnv = process.env.CASBIN_REDIS;
  if (typeof watcherConnectionEnv === 'string' && watcherConnectionEnv.trim() !== '') {
    console.log('Adding Redis watcher to Casbin enforcer');
    const watcher = await RedisWatcher.newWatcher(watcherConnectionEnv);
    enforcer.setWatcher(watcher);

    loadPolicyCallback ??= async (e: Enforcer): Promise<void> => {
      console.log('Policy change detected, reloading policies');
      await e.loadPolicy();
      console.log('policy reload completed');
    };

    watcher.setUpdateCallback(async () => {
      await loadPolicyCallback!(enforcer);
    });
  }
}

// For testing only: reset memoization
// eslint-disable-next-line @typescript-eslint/naming-convention
export function __resetEnforcerMemo__(): void {
  enforcerPromiseMap.clear();
}
