import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // 1. First create the pgcrypto extension if it doesn't exist
  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`.execute(db);

  // 2. Then alter the column to add the default UUID generation
  await sql`
    ALTER TABLE public_users.users 
    ALTER COLUMN id SET DEFAULT gen_random_uuid()
  `.execute(db);

  // 3. Optional: Update any existing null values
  await sql`
    UPDATE public_users.users 
    SET id = gen_random_uuid() 
    WHERE id IS NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  // Remove the default value
  await sql`
    ALTER TABLE public_users.users 
    ALTER COLUMN id DROP DEFAULT
  `.execute(db);

  // Optionally drop the extension (only if you created it here)
  // await sql`DROP EXTENSION IF EXISTS pgcrypto`.execute(db);
}