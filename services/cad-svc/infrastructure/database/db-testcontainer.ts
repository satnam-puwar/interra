import { GenericContainer, Network } from 'testcontainers';
import * as path from 'path';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export async function setupDatabaseSnapshot() {
  // Create a shared network for the containers
  const network = await new Network().start();

  const pgContainer = await new PostgreSqlContainer('postgis/postgis:15-3.4')
    .withDatabase('identity')
    .withNetwork(network)
    .withNetworkAliases('postgres')
    .start();

  const connectionConfig = {
    host: pgContainer.getHost(),
    port: pgContainer.getPort(),
    user: pgContainer.getUsername(),
    password: pgContainer.getPassword(),
    database: pgContainer.getDatabase(),
  };

  // Pre-create minimal schemas / tables required by tests but not included in this service's migrations.
  // Some tests expect a `core.agencies` table to exist; create a lightweight version here so inserts succeed.
  const pool = new Pool({
    host: connectionConfig.host,
    port: connectionConfig.port,
    user: connectionConfig.user,
    password: connectionConfig.password,
    database: connectionConfig.database,
  });

  try {
    await pool.query(`CREATE SCHEMA IF NOT EXISTS core;`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS core.agencies (
        id uuid PRIMARY KEY,
        tenant_id uuid NOT NULL,
        name text NOT NULL,
        created_by uuid,
        created_at timestamptz,
        updated_by uuid,
        updated_at timestamptz
      );
    `);
    // Create lookup schema/table needed by some tests (states lookup)
    await pool.query(`CREATE SCHEMA IF NOT EXISTS lookup;`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lookup.states (
        id uuid PRIMARY KEY,
        fips_state text NOT NULL,
        name text NOT NULL,
        geom geometry
      );
    `);
  } finally {
    await pool.end();
  }

  const migrationsDir = path.resolve(__dirname, 'migrations');
  const flywayContainer = await new GenericContainer('flyway/flyway')
    .withNetwork(network)
    .withCommand([
      '-locations=filesystem:/flyway/sql',
      // Use the network alias with fixed port 5432 (PostgreSQL's default internal port)
      `-url=jdbc:postgresql://postgres:5432/${connectionConfig.database}`,
      `-user=${connectionConfig.user}`,
      `-password=${connectionConfig.password}`,
      'migrate',
    ])
    .withBindMounts([
      {
        source: migrationsDir,
        target: '/flyway/sql',
      },
    ])
    .start();

  // Get and log container logs
  const logs = await flywayContainer.logs();
  let logContent = '';

  logs.on('data', chunk => {
    logContent += chunk.toString();
  });

  // Wait for logs to be fully read
  await new Promise(resolve => {
    logs.on('end', resolve);
  });

  // Check for success in logs
  if (logContent.includes('Successfully applied')) {
    await pgContainer.snapshot();
    return { pgContainer, connectionConfig, network };
  }

  console.error('Flyway migration failed. Logs:', logContent);

  throw new Error('Flyway migration failed. Check the logs for details.');
}
