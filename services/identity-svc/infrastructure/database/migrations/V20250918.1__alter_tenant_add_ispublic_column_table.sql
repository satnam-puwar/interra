
ALTER TABLE "identity"."tenants"
ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_tenants_is_public ON "identity"."tenants" (is_public);