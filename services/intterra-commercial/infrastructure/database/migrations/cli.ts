import * as path from 'path';
import * as fs from 'fs/promises';
import { Kysely, PostgresDialect, sql, CamelCasePlugin } from 'kysely';
import pg from 'pg';
import type { IntterraCommercialDB } from '../database.js';
import { fileURLToPath } from 'url';

const fileName = fileURLToPath(import.meta.url);
const dirName = path.dirname(fileName);

interface MigrationModule {
  up: (db: Kysely<any>) => Promise<void>;
  down: (db: Kysely<any>) => Promise<void>;
}

async function getMigrationFiles(): Promise<string[]> {
  const migrationsDir = dirName;
  const files = await fs.readdir(migrationsDir);

  return files
    .filter(file => file.endsWith('.ts') && file !== 'migrate.ts' && file !== 'cli.ts')
    .sort();
}

export class MigrationManager {
  private readonly db: Kysely<IntterraCommercialDB>;

  constructor() {
    this.db = new Kysely<IntterraCommercialDB>({
      dialect: new PostgresDialect({
        pool: new pg.Pool({
          connectionString: process.env.PG_CONNECTION_STRING ??
            'postgresql://postgres:password@localhost:5432/intterra_commercial'
        }),
      }),
      plugins: [new CamelCasePlugin()],
    });
  }

  async init(): Promise<void> {
    return await this.createMigrationsTable();
  }

  private async createMigrationsTable(): Promise<void> {
    return await this.db.schema
      .createTable('migrations')
      .ifNotExists()
      .addColumn('id', 'serial', (col) => col.primaryKey())
      .addColumn('name', 'varchar(255)', (col) => col.notNull().unique())
      .addColumn('executedAt', 'timestamptz', (col) => col.defaultTo(sql`now()`))
      .execute();
  }

  async getExecutedMigrations(): Promise<string[]> {
    try {
      const result = await this.db
        .selectFrom('migrations')
        .select('name')
        .orderBy('executedAt', 'asc')
        .execute();

      return result.map(row => row.name);
    } catch (error) {
      console.log(error);
      return [];
    }
  }

  async up(targetMigration?: string): Promise<void> {
    console.log('🚀 Running migrations...');

    const allMigrations = await getMigrationFiles();
    const executedMigrations = await this.getExecutedMigrations();

    let migrationsToRun = allMigrations.filter(
      migration => !executedMigrations.includes(migration)
    );

    if (targetMigration !== undefined && targetMigration !== '') {
      const targetIndex = migrationsToRun.indexOf(targetMigration);
      if (targetIndex === -1) {
        throw new Error(`Migration ${targetMigration} not found or already executed`);
      }
      migrationsToRun = migrationsToRun.slice(0, targetIndex + 1);
    }

    for (const migrationFile of migrationsToRun) {
      console.log(`🔄 Running migration: ${migrationFile}`);

      const migrationPath = path.join(dirName, migrationFile);
      const migration: MigrationModule = await import(migrationPath);

      await migration.up(this.db);
      await this.markMigrationAsExecuted(migrationFile);

      console.log(`✅ Migration ${migrationFile} completed`);
    }

    if (migrationsToRun.length === 0) {
      console.log('✅ No pending migrations');
    }
  }

  async down(targetMigration: string): Promise<void> {
    console.log('🔄 Rolling back migrations...');

    const executedMigrations = await this.getExecutedMigrations();
    const targetIndex = executedMigrations.indexOf(targetMigration);

    if (targetIndex === -1) {
      throw new Error(`Migration ${targetMigration} not found in executed migrations`);
    }

    const migrationsToRollback = executedMigrations
      .slice(targetIndex)
      .reverse();

    for (const migrationFile of migrationsToRollback) {
      console.log(`🔄 Rolling back migration: ${migrationFile}`);

      const migrationPath = path.join(dirName, migrationFile);
      const migration: MigrationModule = await import(migrationPath);

      await migration.down(this.db);
      await this.removeMigrationRecord(migrationFile);
      console.log(`✅ Rolled back migration: ${migrationFile}`);
    }
  }

  private async markMigrationAsExecuted(migrationName: string): Promise<void> {
    await this.db
      .insertInto('migrations')
      .values({ name: migrationName })
      .execute();
  }

  private async removeMigrationRecord(migrationName: string): Promise<void> {
    await this.db
      .deleteFrom('migrations')
      .where('name', '=', migrationName)
      .execute();
  }

  async destroy(): Promise<void> {
    await this.db.destroy();
  }
}

async function main(): Promise<void> {
  const [command, target] = process.argv.slice(2);

  const migrationManager = new MigrationManager();
  await migrationManager.init();

  try {
    switch (command) {
      case 'up':
        await migrationManager.up(target);
        break;
      case 'down':
        if (!target) {
          console.error('❌ Target migration required for rollback');
          process.exit(1);
        }
        await migrationManager.down(target);
        break;
      case 'status':
        const executed = await migrationManager.getExecutedMigrations();
        const all = await getMigrationFiles();
        const pending = all.filter(m => !executed.includes(m));

        console.log('📊 Migration Status:');
        console.log(`Executed: ${executed.length}`);
        console.log(`Pending: ${pending.length}`);

        if (executed.length > 0) {
          console.log('\nExecuted migrations:');
          executed.forEach(m => console.log(`  ✅ ${m}`));
        }

        if (pending.length > 0) {
          console.log('\nPending migrations:');
          pending.forEach(m => console.log(`  ⏳ ${m}`));
        }
        break;
      default:
        console.log('Usage:');
        console.log('  npm run migrate:up [target]     - Run migrations');
        console.log('  npm run migrate:down <target>   - Rollback to target');
        console.log('  npm run migrate:status          - Show migration status');
    }
  } catch (error: unknown) {
    console.error('❌ Migration command failed:', error);
    process.exit(1);
  } finally {
    await migrationManager.destroy();
  }
}

// Run if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  void main().catch((error: unknown) => {
    console.error('Unhandled error in main execution:', error);
    process.exit(1);
  });
}
