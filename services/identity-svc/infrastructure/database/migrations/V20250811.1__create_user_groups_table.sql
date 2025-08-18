CREATE TABLE IF NOT EXISTS "identity"."user_groups" (
    user_id UUID NOT NULL REFERENCES "identity"."users"(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES "identity"."groups"(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, group_id)
);

CREATE INDEX idx_user_group_created_by ON "identity"."user_groups" (created_by);
CREATE INDEX idx_user_group_updated_by ON "identity"."user_groups" (updated_by);
CREATE INDEX idx_user_group_created_at ON "identity"."user_groups" (created_at);
CREATE INDEX idx_user_group_updated_at ON "identity"."user_groups" (updated_at);
CREATE INDEX idx_user_groups_user_id ON "identity"."user_groups" (user_id);
CREATE INDEX idx_user_groups_group_id ON "identity"."user_groups" (group_id);

CREATE OR REPLACE FUNCTION "identity".trigger_user_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_user_groups_updated_at
    BEFORE UPDATE ON "identity"."user_groups"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_user_groups_updated_at();
