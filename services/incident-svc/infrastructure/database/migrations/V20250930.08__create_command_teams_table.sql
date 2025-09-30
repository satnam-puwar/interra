CREATE TABLE IF NOT EXISTS "core"."command_teams" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_command_teams_tenant_id ON "core"."command_teams" (tenant_id);
CREATE INDEX idx_command_teams_name ON "core"."command_teams" (name);
CREATE INDEX idx_command_teams_created_by ON "core"."command_teams" (created_by);
CREATE INDEX idx_command_teams_updated_by ON "core"."command_teams" (updated_by);
CREATE INDEX idx_command_teams_created_at ON "core"."command_teams" (created_at);
CREATE INDEX idx_command_teams_updated_at ON "core"."command_teams" (updated_at);
CREATE INDEX idx_command_teams_deleted_at ON "core"."command_teams" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_command_teams_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_command_teams_updated_at
    BEFORE UPDATE ON "core"."command_teams"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_command_teams_updated_at();