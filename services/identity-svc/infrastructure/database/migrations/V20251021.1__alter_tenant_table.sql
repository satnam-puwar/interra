ALTER TABLE "identity"."tenants"
ADD COLUMN IF NOT EXISTS external_auth_id UUID NULL;