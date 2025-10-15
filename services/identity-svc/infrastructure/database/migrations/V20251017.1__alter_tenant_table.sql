ALTER TABLE "identity"."tenants"
ADD COLUMN IF NOT EXISTS fusion_auth_id UUID NULL;