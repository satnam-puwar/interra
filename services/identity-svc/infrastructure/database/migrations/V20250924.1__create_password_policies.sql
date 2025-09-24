CREATE TABLE IF NOT EXISTS "identity"."password_policies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID UNIQUE NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    -- Character Length Restrictions
    min_length INT NOT NULL DEFAULT 8,
    max_length INT,
    CONSTRAINT chk_password_length CHECK (max_length IS NULL OR max_length >= min_length),

    -- Character Type Restrictions
    require_uppercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_lowercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_number BOOLEAN NOT NULL DEFAULT FALSE,
    require_special_char BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Password History / Re-use Policy
    enforce_history BOOLEAN NOT NULL DEFAULT FALSE,
    history_count INT,
    CONSTRAINT chk_history_when_enforced CHECK (
     (NOT enforce_history AND history_count IS NULL) OR
     (enforce_history AND history_count BETWEEN 1 AND 24)
    ),
    
    -- Password Age Policy
    enable_max_age BOOLEAN NOT NULL DEFAULT FALSE,
    max_age_days INT,
    CONSTRAINT chk_max_age_when_enabled CHECK (
     (NOT enable_max_age AND max_age_days IS NULL) OR
     (enable_max_age AND max_age_days BETWEEN 1 AND 365)
    ),

    enable_min_age BOOLEAN NOT NULL DEFAULT FALSE,
    min_age_days INT,
    CONSTRAINT chk_min_age_when_enabled CHECK (
     (NOT enable_min_age AND min_age_days IS NULL) OR
     (enable_min_age AND min_age_days BETWEEN 1 AND 90)
    ),
    
    CONSTRAINT chk_min_le_max_when_both_enabled CHECK (
      (NOT enable_min_age OR NOT enable_max_age OR min_age_days <= max_age_days)
    ),

    -- Password Reset Policy
    require_change_on_first_login BOOLEAN NOT NULL DEFAULT FALSE,

    -- Audit columns
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_policies_tenant_id ON "identity"."password_policies" (tenant_id);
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