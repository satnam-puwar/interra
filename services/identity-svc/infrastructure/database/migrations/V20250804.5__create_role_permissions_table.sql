CREATE TABLE IF NOT EXISTS "identity"."role_permissions" (
    permission_id UUID NOT NULL REFERENCES "identity"."permissions"(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES "identity"."roles"(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (permission_id, role_id)
);


CREATE INDEX idx_role_permission_permission_id ON "identity"."role_permissions" (permission_id);
CREATE INDEX idx_role_permission_role_id ON "identity"."role_permissions" (role_id);
CREATE INDEX idx_role_permission_created_by ON "identity"."role_permissions" (created_by);
CREATE INDEX idx_role_permission_updated_by ON "identity"."role_permissions" (updated_by);
CREATE INDEX idx_role_permission_created_at ON "identity"."role_permissions" (created_at);
CREATE INDEX idx_role_permission_updated_at ON "identity"."role_permissions" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_role_permissions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_role_permissions_updated_at
    BEFORE UPDATE ON "identity"."role_permissions"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_role_permissions_updated_at();
