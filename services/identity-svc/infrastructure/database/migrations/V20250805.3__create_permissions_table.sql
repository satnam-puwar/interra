CREATE TABLE IF NOT EXISTS "identity"."permissions" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    module_id UUID NOT NULL REFERENCES "identity"."modules"(id) ON DELETE CASCADE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


CREATE UNIQUE INDEX idx_permissions_key_module ON "identity"."permissions" (LOWER(key));
CREATE INDEX idx_permissions_key ON "identity"."permissions" (LOWER(key));
CREATE INDEX idx_permissions_name ON "identity"."permissions" (LOWER(name));
CREATE INDEX idx_permissions_created_by ON "identity"."permissions" (created_by);

CREATE OR REPLACE FUNCTION "identity".trigger_permissions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_permissions_updated_at
    BEFORE UPDATE ON "identity"."permissions"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_permissions_updated_at();