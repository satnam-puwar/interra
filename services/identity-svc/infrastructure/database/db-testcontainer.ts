/* v8 ignore start */
import * as path from 'path';
import * as fs from 'fs';
import { Client } from 'pg';
import { PostgreSqlContainer } from '@testcontainers/postgresql';

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export async function setupDatabaseSnapshot() {
  // Start a PostgreSQL container (no custom Docker network needed)
  const pgContainer = await new PostgreSqlContainer('postgres:15-alpine')
    .withDatabase('identity')
    .start();

  const connectionConfig = {
    host: pgContainer.getHost(),
    port: pgContainer.getPort(),
    user: pgContainer.getUsername(),
    password: pgContainer.getPassword(),
    database: pgContainer.getDatabase(),
  };

  // Run SQL migrations directly via pg client to avoid extra containers/networks
  const migrationsDir = path.resolve(__dirname, 'migrations');
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter(f => f.toLowerCase().endsWith('.sql'))
    .sort();

  const client = new Client({
    host: connectionConfig.host,
    port: connectionConfig.port,
    user: connectionConfig.user,
    password: connectionConfig.password,
    database: connectionConfig.database,
  });

  try {
    await client.connect();
    for (const file of sqlFiles) {
      const script = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      if (script.trim().length === 0) continue;
      // Split on Flyway-style statement separators is risky; execute as a single script
      await client.query(script);
    }
  } catch (err) {
    console.error('Migration execution failed:', err);
    throw err;
  } finally {
    await client.end();
  }

  // Snapshot the initialized database for fast test restores
  await pgContainer.snapshot();
  return { pgContainer, connectionConfig } as const;
}
