import type { Kysely} from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Drop existing table if it exists
  await sql`DROP TABLE IF EXISTS "public_users"."users"`.execute(db);

  // Create updated users table for Cognito integration
  await db.schema
    .createTable('public_users.users')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_random_uuid()`)
    )

    // Cognito integration
    .addColumn('cognito_id', 'text', (col) => col.notNull().unique())

    // User information
    .addColumn('email', 'text', (col) => col.notNull().unique())
    .addColumn('first_name', 'text', (col) => col.notNull())
    .addColumn('last_name', 'text', (col) => col.notNull())

    // Account status (local control)
    .addColumn('is_active', 'boolean', (col) => col.defaultTo(true).notNull())

    // Audit fields
    .addColumn('created_at', 'timestamptz', (col) =>
      col.defaultTo(sql`now()`).notNull()
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.defaultTo(sql`now()`).notNull()
    )
    .addColumn('last_login_at', 'timestamptz')
    .execute();

  // Create indexes for performance
  await db.schema
    .createIndex('idx_users_cognito_id')
    .on('public_users.users')
    .column('cognito_id')
    .execute();

  await db.schema
    .createIndex('idx_users_email')
    .on('public_users.users')
    .column('email')
    .execute();

  await db.schema
    .createIndex('idx_users_active')
    .on('public_users.users')
    .column('is_active')
    .execute();

  await db.schema
    .createIndex('idx_users_last_login')
    .on('public_users.users')
    .column('last_login_at')
    .execute();

  // Create trigger to auto-update updated_at
  await sql`
    CREATE OR REPLACE FUNCTION update_updated_at_column()
    RETURNS TRIGGER AS $$
    BEGIN
        NEW.updated_at = now();
        RETURN NEW;
    END;
    $$ language 'plpgsql'
  `.execute(db);

  await sql`
    CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON "public_users"."users"
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS update_users_updated_at ON "public_users"."users"`.execute(db);
  await sql`DROP FUNCTION IF EXISTS update_updated_at_column()`.execute(db);
  await db.schema.dropTable('public_users.users').execute();
}