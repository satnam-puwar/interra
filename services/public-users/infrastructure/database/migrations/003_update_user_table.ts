import type { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Add optional password column, providerId, and remove cognito_id
  await db.schema
    .alterTable('public_users.users')
    .dropColumn('cognito_id')
    .addColumn('password', 'text') // Made optional by removing .notNull()
    .addColumn('providerId', 'text') // New providerId column
    .execute();

  // Drop the cognito_id index
  await db.schema
    .dropIndex('idx_users_cognito_id')
    .ifExists()
    .execute();

  // Add index for providerId (assuming you'll query by it)
  await db.schema
    .createIndex('idx_users_provider_id')
    .on('public_users.users')
    .column('providerId')
    .execute();

  // Optional: Keep password index if needed
  await db.schema
    .createIndex('idx_users_password')
    .on('public_users.users')
    .column('password')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  // Revert changes - add cognito_id back and remove new columns
  await db.schema
    .alterTable('public_users.users')
    .dropColumn('password')
    .dropColumn('providerId')
    .addColumn('cognito_id', 'text', (col) => col.notNull().unique())
    .execute();

  // Recreate cognito_id index
  await db.schema
    .createIndex('idx_users_cognito_id')
    .on('public_users.users')
    .column('cognito_id')
    .execute();

  // Drop added indexes
  await db.schema
    .dropIndex('idx_users_provider_id')
    .ifExists()
    .execute();

  await db.schema
    .dropIndex('idx_users_password')
    .ifExists()
    .execute();
}