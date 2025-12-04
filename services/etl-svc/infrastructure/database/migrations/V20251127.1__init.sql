-- Create the ETL schema
CREATE SCHEMA IF NOT EXISTS etl;

-- Create the extensions, handling various environments
-- including those without superuser privileges (e.g., Azure Cosmos DB for PostgreSQL).
DO $$
BEGIN
  -- Works on local Docker, self-hosted, RDS, etc.
  EXECUTE 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"';
  EXECUTE 'CREATE EXTENSION IF NOT EXISTS pgcrypto';

EXCEPTION
  WHEN insufficient_privilege THEN
    -- On Azure Cosmos DB for PostgreSQL (no superuser), use the helper:
    BEGIN
      PERFORM create_extension('uuid-ossp');
      PERFORM create_extension('pgcrypto');
    EXCEPTION
      WHEN undefined_function THEN
        RAISE EXCEPTION
          'CREATE EXTENSION failed (no superuser) and create_extension() helper was not found. Are you on Cosmos DB for PostgreSQL?';
    END;
END$$;
