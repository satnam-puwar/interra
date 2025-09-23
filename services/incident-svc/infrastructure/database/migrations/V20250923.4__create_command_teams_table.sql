CREATE TABLE IF NOT EXISTS "incident"."command_teams" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    "name" TEXT NOT NULL,
    description TEXT,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_command_teams_tenant_id ON "incident"."command_teams" (tenant_id);
CREATE INDEX idx_command_teams_name ON "incident"."command_teams" ("name");
CREATE INDEX idx_command_teams_created_at ON "incident"."command_teams" (created_at);
CREATE INDEX idx_command_teams_deleted_at ON "incident"."command_teams" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_command_teams_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_command_teams_updated_at
    BEFORE UPDATE ON "incident"."command_teams"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_command_teams_updated_at();