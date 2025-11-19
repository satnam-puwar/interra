-- Create proximity notification system database schema
-- This migration creates the schema and extensions needed for the proximity notification system

-- Create the extensions, handling various environments
-- including those without superuser privileges (e.g., Azure Cosmos DB for PostgreSQL).
DO $$
BEGIN
    -- Works on local Docker, self-hosted, RDS, etc.
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pgcrypto';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS postgis';

EXCEPTION
    WHEN insufficient_privilege THEN
        -- On Azure Cosmos DB for PostgreSQL (no superuser), use the helper:
        BEGIN
            PERFORM create_extension('uuid-ossp');
            PERFORM create_extension('pgcrypto');
            PERFORM create_extension('pg_stat_statements');
            PERFORM create_extension('postgis');
        EXCEPTION
            WHEN undefined_function THEN
                RAISE EXCEPTION
                    'CREATE EXTENSION failed (no superuser) and create_extension() helper was not found. Are you on Cosmos DB for PostgreSQL?';
        END;
END$$;

-- Create schema for proximity notification system
CREATE SCHEMA IF NOT EXISTS proximity;

-- Create updated_at trigger functions
CREATE OR REPLACE FUNCTION proximity.trigger_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add comments for documentation
COMMENT ON SCHEMA proximity IS 'Schema for proximity notification system tables and functions';
