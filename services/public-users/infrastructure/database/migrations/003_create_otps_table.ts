import type { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('public_users.otps')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(db.fn('gen_random_uuid')))
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('otp_code', 'varchar(6)', (col) => col.notNull())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('is_used', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(db.fn('now')).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(db.fn('now')).notNull())
    .execute();

  await db.schema
    .createIndex('idx_otps_email_code')
    .ifNotExists()
    .on('public_users.otps')
    .columns(['email', 'otp_code'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('public_users.otps').ifExists().execute();
}
