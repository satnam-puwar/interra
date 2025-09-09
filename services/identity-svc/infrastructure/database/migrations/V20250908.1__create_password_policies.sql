CREATE TABLE IF NOT EXISTS "identity"."password_policies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    -- Character Length Restrictions
    min_length INT NOT NULL DEFAULT 8,
    max_length INT,

    -- Character Type Restrictions
    require_uppercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_lowercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_number BOOLEAN NOT NULL DEFAULT FALSE,
    require_special_char BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Password History / Re-use Policy
    enforce_history BOOLEAN NOT NULL DEFAULT FALSE,
    history_count INT,
    
    -- Password Age Policy
    enable_max_age BOOLEAN NOT NULL DEFAULT FALSE,
    max_age_days INT,
    enable_min_age BOOLEAN NOT NULL DEFAULT FALSE,
    min_age_days INT,
    
    -- Password Reset Policy
    require_change_on_first_login BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Optional: Columns for temporary password policies, if different
    -- temp_pass_min_length INT,
    -- temp_pass_require_uppercase BOOLEAN,
    -- temp_pass_require_lowercase BOOLEAN,
    -- temp_pass_require_number BOOLEAN,
    -- temp_pass_require_special_char BOOLEAN,

    -- Audit columns
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_policiess_tenant_id ON "identity"."password_policies" (tenant_id);
CREATE INDEX idx_password_policies_created_by ON "identity"."password_policies" (created_by);
CREATE INDEX idx_password_policies_updated_by ON "identity"."password_policies" (updated_by);

CREATE OR REPLACE FUNCTION "identity".trigger_password_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_password_policies_updated_at
    BEFORE UPDATE ON "identity"."password_policies"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_password_policies_updated_at();