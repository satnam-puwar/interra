-- Create user_mfa table
CREATE TABLE IF NOT EXISTS "identity"."user_mfa" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Relation to user
    user_id UUID NOT NULL REFERENCES "identity"."users"(id) ON DELETE CASCADE,
    
    -- MFA details
    mfa_type TEXT NOT NULL,       -- e.g. 'phone', 'email', 'authenticator', 'fusionauth'
    mfa_value TEXT,               -- optional: phone number, email, secret, etc.
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    -- Audit fields
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Ensure user cannot have duplicate MFA type
    UNIQUE (user_id, mfa_type)
);

-- Indexes for faster queries
CREATE INDEX idx_user_mfa_user_id ON "identity"."user_mfa" (user_id);
CREATE INDEX idx_user_mfa_mfa_type ON "identity"."user_mfa" (mfa_type);
CREATE INDEX idx_user_mfa_is_enabled ON "identity"."user_mfa" (is_enabled);
CREATE INDEX idx_user_mfa_created_by ON "identity"."user_mfa" (created_by);
CREATE INDEX idx_user_mfa_updated_by ON "identity"."user_mfa" (updated_by);
CREATE INDEX idx_user_mfa_created_at ON "identity"."user_mfa" (created_at);
CREATE INDEX idx_user_mfa_updated_at ON "identity"."user_mfa" (updated_at);

-- Trigger function to auto-update updated_at
CREATE OR REPLACE FUNCTION "identity".trigger_user_mfa_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach trigger to user_mfa table
CREATE TRIGGER trigger_user_mfa_updated_at
    BEFORE UPDATE ON "identity"."user_mfa"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_user_mfa_updated_at();
