import type { Enforcer } from 'casbin';
import { newEnforcer } from 'casbin';
import { BasicAdapter } from 'casbin-basic-adapter';
import path from 'node:path';
import { Client } from 'pg';
import type { EnforcerDriver } from './authorization-service.types';
import { ConfigurationError } from '@intterra/errors';

/**
 * Creates (and memoizes) a Casbin enforcer backed by Postgres via basic-adapter.
 */
let enforcerPromise: Promise<Enforcer> | null = null;

export async function buildEnforcer(driver?: EnforcerDriver | string): Promise<Enforcer> {
  enforcerPromise ??= (async (): Promise<Enforcer> => {
    driver ??= 'csv';

    // Load the model .conf file
    const modelEnv = process.env.CASBIN_ENFORCER_MODEL_PATH;
    let modelPath: string;
    if (typeof modelEnv === 'string' && modelEnv.trim() !== '') {
      modelPath = path.isAbsolute(modelEnv) ? modelEnv : path.resolve(process.cwd(), modelEnv);
    } else {
      modelPath = path.resolve(__dirname, '../model/model.conf');
    }

    if (driver === 'pg') {
      // Use Postgres adapter
      const pgConnection =
        process.env.CASBIN_PG_CONNECTION_STRING ??
        // 'postgresql://local-admin:local-dev@dev-pg-1:5432/authz';
        'postgresql://local-admin:local-dev@localhost:5433/authz';
      if (pgConnection == null || pgConnection.trim() === '') {
        throw new Error('CASBIN_PG_CONNECTION_STRING environment variable is not set');
      }

      // You can also use a connection string if you prefer.
      const client = new Client({
        connectionString: pgConnection,
      });

      // Create the BasicAdapter for 'pg'. By default it uses/creates a table named "casbin_rule".
      const tableName = process.env.CASBIN_TABLE_NAME ?? 'casbin_policies'; // instead of the default 'casbin_rule'
      const adapter = await BasicAdapter.newAdapter('pg', client, tableName);

      // Initialize the enforcer with your model and the adapter.
      const e = await newEnforcer(modelPath, adapter);

      // Load policies from DB into memory.
      await e.loadPolicy();

      return e;
    } else if (driver === 'csv') {
      // Load the csv file
      const policyEnv = process.env.CASBIN_ENFORCER_POLICY_PATH;
      let policyPath: string;
      if (typeof policyEnv === 'string' && policyEnv.trim() !== '') {
        policyPath = path.isAbsolute(policyEnv)
          ? policyEnv
          : path.resolve(process.cwd(), policyEnv);
      } else {
        policyPath = path.resolve(__dirname, '../policy/policy.csv');
      }

      // Initialize the enforcer with your model and the adapter.
      const e = await newEnforcer(modelPath, policyPath);
      return e;
    } else {
      throw new ConfigurationError(`Unknown driver provided: ${driver}`);
    }
  })();
  return enforcerPromise;
}
