-- Create tenant_login_policy table
CREATE TABLE IF NOT EXISTS "identity"."tenant_login_policy" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id),
    user_action_id UUID NULL,
    max_failed_attempts INTEGER NULL,
    lock_duration INTEGER NULL,
    lock_duration_unit VARCHAR(10) NOT NULL,
    login_policy_name VARCHAR(255) NULL,
    login_policy_description TEXT NULL,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(tenant_id)
);

-- Create indexes
CREATE INDEX idx_tenant_login_policy_tenant_id ON "identity"."tenant_login_policy" (tenant_id);
CREATE INDEX idx_tenant_login_policy_user_action_id ON "identity"."tenant_login_policy" (user_action_id);
CREATE INDEX idx_tenant_login_policy_created_by ON "identity"."tenant_login_policy" (created_by);
CREATE INDEX idx_tenant_login_policy_created_at ON "identity"."tenant_login_policy" (created_at);
CREATE INDEX idx_tenant_login_policy_updated_at ON "identity"."tenant_login_policy" (updated_at);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION "identity".trigger_tenant_login_policy_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_tenant_login_policy_updated_at ON "identity"."tenant_login_policy";
CREATE TRIGGER trigger_tenant_login_policy_updated_at
    BEFORE UPDATE ON "identity"."tenant_login_policy"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_tenant_login_policy_updated_at();

