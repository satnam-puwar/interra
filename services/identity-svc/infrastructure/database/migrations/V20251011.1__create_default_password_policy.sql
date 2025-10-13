-- Create default password policy table (based on password_policies but without tenant_id)
CREATE TABLE IF NOT EXISTS "identity"."default_password_policy" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Character Length Restrictions
    min_length INT NOT NULL DEFAULT 8,
    max_length INT,
    CONSTRAINT chk_default_min_length CHECK (min_length >= 1),
    CONSTRAINT chk_default_password_length CHECK (max_length IS NULL OR max_length >= min_length),

    -- Character Type Restrictions
    require_uppercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_lowercase BOOLEAN NOT NULL DEFAULT FALSE,
    require_number BOOLEAN NOT NULL DEFAULT FALSE,
    require_special_char BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Password History / Re-use Policy
    enforce_history BOOLEAN NOT NULL DEFAULT FALSE,
    history_count INT,
    CONSTRAINT chk_default_history_when_enforced CHECK (
     (NOT enforce_history AND history_count IS NULL) OR
     (enforce_history AND history_count BETWEEN 1 AND 24)
    ),
    
    -- Password Age Policy
    enable_max_age BOOLEAN NOT NULL DEFAULT FALSE,
    max_age_days INT,
    CONSTRAINT chk_default_max_age_when_enabled CHECK (
     (NOT enable_max_age AND max_age_days IS NULL) OR
     (enable_max_age AND max_age_days BETWEEN 1 AND 365)
    ),

    enable_min_age BOOLEAN NOT NULL DEFAULT FALSE,
    min_age_days INT,
    CONSTRAINT chk_default_min_age_when_enabled CHECK (
     (NOT enable_min_age AND min_age_days IS NULL) OR
     (enable_min_age AND min_age_days BETWEEN 1 AND 90)
    ),
    
    CONSTRAINT chk_default_min_le_max_when_both_enabled CHECK (
      (NOT enable_min_age OR NOT enable_max_age OR min_age_days <= max_age_days)
    ),

    -- Password Reset Policy
    require_change_on_first_login BOOLEAN NOT NULL DEFAULT FALSE,

    -- Audit columns (using system user for default policy operations)
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create trigger for updating updated_at timestamp
CREATE OR REPLACE FUNCTION "identity".trigger_default_password_policy_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_default_password_policy_updated_at
    BEFORE UPDATE ON "identity"."default_password_policy"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_default_password_policy_updated_at();

-- Insert the initial default password policy record
-- Using system user ID: 12345678-1234-4123-a123-123456789012
INSERT INTO "identity"."default_password_policy" (
    min_length,
    max_length,
    require_uppercase,
    require_lowercase,
    require_number,
    require_special_char,
    enforce_history,
    history_count,
    enable_max_age,
    max_age_days,
    enable_min_age,
    min_age_days,
    require_change_on_first_login,
    created_by,
    updated_by,
    created_at,
    updated_at
) VALUES (
    8,                                                    -- min_length
    128,                                                  -- max_length
    true,                                                 -- require_uppercase
    true,                                                 -- require_lowercase
    true,                                                 -- require_number
    false,                                                -- require_special_char
    true,                                                 -- enforce_history
    3,                                                    -- history_count
    true,                                                 -- enable_max_age
    90,                                                   -- max_age_days
    true,                                                 -- enable_min_age
    1,                                                    -- min_age_days
    true,                                                 -- require_change_on_first_login
    '12345678-1234-4123-a123-123456789012',              -- created_by (system user)
    '12345678-1234-4123-a123-123456789012',              -- updated_by (system user)
    NOW(),                                               -- created_at
    NOW()                                                -- updated_at
);

-- Add constraint to ensure only one record exists in the table
CREATE UNIQUE INDEX idx_default_password_policy_singleton 
ON "identity"."default_password_policy" ((true));

-- Add comment explaining the singleton pattern
COMMENT ON TABLE "identity"."default_password_policy" IS 'System-wide default password policy. Only one record should exist.';
COMMENT ON INDEX "identity"."idx_default_password_policy_singleton" IS 'Ensures only one default password policy record exists in the system.';