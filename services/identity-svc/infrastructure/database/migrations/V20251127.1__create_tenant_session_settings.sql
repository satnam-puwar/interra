-- Create Tenant Session Settings table
CREATE TABLE IF NOT EXISTS "identity"."tenant_session_settings" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    max_concurrent_sessions INTEGER NOT NULL DEFAULT 5,
    max_inactive_period_seconds INTEGER NOT NULL DEFAULT 3600,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_tenant_session_settings_tenant_id ON "identity"."tenant_session_settings" (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_session_settings_max_concurrent_sessions ON "identity"."tenant_session_settings" (max_concurrent_sessions);
CREATE INDEX IF NOT EXISTS idx_tenant_session_settings_created_by ON "identity"."tenant_session_settings" (created_by);
CREATE INDEX IF NOT EXISTS idx_tenant_session_settings_created_at ON "identity"."tenant_session_settings" (created_at);
CREATE INDEX IF NOT EXISTS idx_tenant_session_settings_updated_at ON "identity"."tenant_session_settings" (updated_at);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION "identity".trigger_tenant_session_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_tenant_session_settings_updated_at ON "identity"."tenant_session_settings";
CREATE TRIGGER trigger_tenant_session_settings_updated_at
    BEFORE UPDATE ON "identity"."tenant_session_settings"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_tenant_session_settings_updated_at();