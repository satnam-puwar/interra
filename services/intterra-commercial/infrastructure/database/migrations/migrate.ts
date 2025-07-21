import * as path from 'path';
import * as fs from 'fs/promises';
import { Kysely, PostgresDialect, sql, CamelCasePlugin } from 'kysely';
import pg from 'pg';
import type { IntterraCommercialDB } from '../database.js';
import { fileURLToPath } from 'url';

const fileName = fileURLToPath(import.meta.url);
const dirName = path.dirname(fileName);

// Create database connection for migrations
function createMigrationDb(): Kysely<IntterraCommercialDB> {
  return new Kysely<IntterraCommercialDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: process.env.PG_CONNECTION_STRING ??
          'postgresql://postgres:password@localhost:5432/intterra_commercial'
      }),
    }),
    plugins: [new CamelCasePlugin()],
  });
}

async function createMigrationsTable(db: Kysely<IntterraCommercialDB>): Promise<void> {
  await db.schema
    .createTable('migrations')
    .ifNotExists()
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('name', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('executedAt', 'timestamptz', (col) => col.defaultTo(sql`now()`))
    .execute();
}

async function getExecutedMigrations(db: Kysely<IntterraCommercialDB>): Promise<string[]> {
  try {
    const result = await db
      .selectFrom('migrations')
      .select('name')
      .execute();

    return result.map(row => row.name);
  } catch (error) {
    console.log(error);
    // Table doesn't exist yet
    return [];
  }
}

async function markMigrationAsExecuted(db: Kysely<IntterraCommercialDB>, migrationName: string): Promise<void> {
  await db
    .insertInto('migrations')
    .values({ name: migrationName })
    .execute();
}

export async function runMigrations(): Promise<void> {
  const db = createMigrationDb();

  try {
    console.log('Starting migration process...');

    await createMigrationsTable(db);

    const migrationsDir = dirName; // Current directory contains migration files
    const migrationFiles = await fs.readdir(migrationsDir);
    const executedMigrations = await getExecutedMigrations(db);

    const pendingMigrations = migrationFiles
      .filter(file => file.endsWith('.ts') && file !== 'migrate.ts' && file !== 'cli.ts')
      .filter(file => !executedMigrations.includes(file))
      .sort();

    if (pendingMigrations.length === 0) {
      console.log('No pending migrations');
      return;
    }

    for (const file of pendingMigrations) {
      console.log(`Running migration: ${file}`);

      const migrationPath = path.join(migrationsDir, file);
      const migration = await import(migrationPath);

      await migration.up(db);
      await markMigrationAsExecuted(db, file);

      console.log(`Migration ${file} completed`);
    }

    console.log('All migrations completed successfully');

  } catch (error: unknown) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await db.destroy();
  }
}

// Run migrations if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      console.log('Migration process finished');
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error('Migration process failed:', error);
      process.exit(1);
    });
}