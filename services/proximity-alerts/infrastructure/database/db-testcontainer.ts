/* v8 ignore start */
import { GenericContainer, Network } from 'testcontainers';
import * as path from 'path';
import { fileURLToPath } from 'url';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { getEnvironment } from '@infrastructure/config/environment';
import pino from 'pino';

const logger = pino({
  level: getEnvironment().logLevel ?? 'info',
  base: { service: 'proximity-alerts-db-testcontainer' },
});

export async function setupDatabaseSnapshot(): Promise<{
  pgContainer: StartedPostgreSqlContainer;
  connectionConfig: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };
}> {
  // Create a shared network for the containers
  const network = await new Network().start();

  // Use PostGIS image since we rely on geography functions in migrations/queries
  const pgContainer = await new PostgreSqlContainer('postgis/postgis:15-3.5-alpine')
    .withDatabase('proximity')
    .withNetwork(network)
    .withNetworkAliases('postgres')
    .start();

  const connectionConfig = {
    host: pgContainer.getHost(),
    port: pgContainer.getPort(),
    user: pgContainer.getUsername(),
    password: pgContainer.getPassword(),
    database: pgContainer.getDatabase(),
  } as const;

  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.resolve(baseDir, 'migrations');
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

  // Get and process migration logs
  const logs = await flywayContainer.logs();
  let logContent = '';
  logs.on('data', chunk => {
    logContent += chunk.toString();
  });
  await new Promise(resolve => {
    logs.on('end', resolve);
  });

  if (logContent.includes('Successfully applied')) {
    await pgContainer.snapshot();
    return { pgContainer, connectionConfig };
  }

  logger.error({ logs: logContent }, 'Flyway migration failed. Logs:');
  throw new Error('Flyway migration failed. Check the logs for details.');
}
