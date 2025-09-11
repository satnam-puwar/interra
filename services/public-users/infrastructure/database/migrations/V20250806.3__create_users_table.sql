CREATE TABLE IF NOT EXISTS "public_users"."users" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Authentication integration
    provider_id TEXT,  -- External auth provider user ID
    
    -- User information
    email TEXT NOT NULL UNIQUE,
    password TEXT,  -- For local auth (optional)
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    phone_number TEXT,  -- Optional phone number for contact
    
    -- Account status
    is_active BOOLEAN DEFAULT true,
    
    -- Audit fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL
);

-- Indexes for performance
CREATE INDEX idx_users_provider_id ON "public_users"."users"(provider_id);
CREATE INDEX idx_users_email ON "public_users"."users"(LOWER(email));
CREATE INDEX idx_users_is_active ON "public_users"."users"(is_active);
CREATE INDEX idx_users_active_created ON "public_users"."users"(is_active, created_at DESC);
CREATE OR REPLACE FUNCTION "public_users".trigger_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_users_updated_at
    BEFORE UPDATE ON "public_users"."users"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_users_updated_at();
