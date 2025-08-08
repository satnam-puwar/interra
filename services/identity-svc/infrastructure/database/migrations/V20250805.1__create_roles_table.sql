CREATE TABLE IF NOT EXISTS "identity"."roles" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT, 
    module_id UUID NOT NULL REFERENCES "identity"."modules"(id) ON DELETE CASCADE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_roles_module_id ON "identity"."roles" (module_id);
CREATE INDEX idx_roles_name ON "identity"."roles" (LOWER(name));
CREATE INDEX idx_roles_name_plain ON "identity"."roles"(name);
CREATE INDEX idx_roles_created_by ON "identity"."roles" (created_by);

CREATE OR REPLACE FUNCTION "identity".trigger_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_roles_updated_at
    BEFORE UPDATE ON "identity"."roles"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_roles_updated_at();