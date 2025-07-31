

/*******************************IHNORE THIS FILE AS FOR NOW***************************************************


CREATE SCHEMA IF NOT EXISTS public_users;

CREATE TABLE IF NOT EXISTS "public_users"."users" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    is_verified BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    reset_token TEXT,
    reset_token_expires_at TIMESTAMP WITH TIME ZONE,
    verification_token TEXT,
    verification_token_expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_login_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_users_email ON "public_users"."users"(email);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON "public_users"."users"(reset_token);
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON "public_users"."users"(verification_token);



------------------------------------------congnit with local db-------------------------------------------

-- Drop existing table if you haven't populated it yet
DROP TABLE IF EXISTS "public_users"."users";

-- Create updated users table for Cognito integration
CREATE TABLE IF NOT EXISTS "public_users"."users" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Cognito integration
    cognito_id TEXT NOT NULL UNIQUE,  -- Cognito sub (primary identifier)

    -- User information
    email TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,

    -- Account status (local control)
    is_active BOOLEAN DEFAULT true,

    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_login_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_cognito_id ON "public_users"."users"(cognito_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON "public_users"."users"(email);
CREATE INDEX IF NOT EXISTS idx_users_active ON "public_users"."users"(is_active);
CREATE INDEX IF NOT EXISTS idx_users_last_login ON "public_users"."users"(last_login_at


*******************************************************************************************************************/

import type { Kysely} from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Create schema if it doesn't exist
  await sql`CREATE SCHEMA IF NOT EXISTS public_users`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP SCHEMA IF EXISTS public_users CASCADE`.execute(db);
}