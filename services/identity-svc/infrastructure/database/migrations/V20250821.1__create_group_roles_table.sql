CREATE TABLE IF NOT EXISTS "identity"."group_roles" (
    group_id UUID NOT NULL REFERENCES "identity"."groups"(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES "identity"."roles"(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, role_id)
);

CREATE INDEX idx_group_role_created_by ON "identity"."group_roles" (created_by);
CREATE INDEX idx_group_role_updated_by ON "identity"."group_roles" (updated_by);
CREATE INDEX idx_group_role_created_at ON "identity"."group_roles" (created_at);
CREATE INDEX idx_group_role_updated_at ON "identity"."group_roles" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_group_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_group_roles_updated_at
    BEFORE UPDATE ON "identity"."group_roles"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_group_roles_updated_at();
