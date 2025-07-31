CREATE TABLE IF NOT EXISTS "identity"."users" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    auth_id UUID NOT NULL,
    first_name TEXT NOT NULL,
    middle_name TEXT,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL,
    username TEXT NOT NULL,
    phone_number TEXT,
    mfa_name TEXT,
    mfa_enabled BOOLEAN DEFAULT FALSE,
    is_system_application_user BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_users_auth_id ON "identity"."users" (auth_id);
CREATE UNIQUE INDEX idx_users_email ON "identity"."users" (email);
CREATE UNIQUE INDEX idx_users_username ON "identity"."users" (username);
CREATE INDEX idx_users_is_active ON "identity"."users" (is_active);
CREATE INDEX idx_users_created_by ON "identity"."users" (created_by);
CREATE INDEX idx_users_created_at ON "identity"."users" (created_at);
CREATE INDEX idx_users_updated_at ON "identity"."users" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_users_updated_at
    BEFORE UPDATE ON "identity"."users"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_users_updated_at();