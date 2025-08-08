CREATE TABLE IF NOT EXISTS "public_users"."policies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Policy details
    type TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    language TEXT NOT NULL DEFAULT 'en',
    
    -- Content
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    
    -- Timestamps
    last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    
    -- Ensure unique combination of type, version, and language
    UNIQUE(type, version, language)
);


CREATE OR REPLACE FUNCTION "public_users".trigger_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_policies_updated_at
    BEFORE UPDATE ON "public_users"."policies"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_policies_updated_at();
