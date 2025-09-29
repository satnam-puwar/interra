CREATE TABLE IF NOT EXISTS "core"."incidents" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    incident_type_id UUID NOT NULL REFERENCES "core"."incident_type"(id),
    incident_sub_type_id UUID REFERENCES "core"."incident_sub_type"(id),
    incident_status UUID NOT NULL REFERENCES "core"."incident_status"(id),
    state TEXT NOT NULL REFERENCES "lookup"."states"(fips_state),
    counties TEXT[],
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    workspace_id UUID,
    incident_command_team UUID REFERENCES "core"."command_teams"(id),
    admin_units TEXT[],
    location_description TEXT,
    geom GEOMETRY(POINT, 4326),
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    has_attachments BOOLEAN NOT NULL DEFAULT FALSE,
    parent_incident_id UUID REFERENCES "core"."incidents"(id),
    hyperlinks JSONB[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incidents_tenant_id ON "core"."incidents" (tenant_id);
CREATE INDEX idx_incidents_incident_type_id ON "core"."incidents" (incident_type_id);
CREATE INDEX idx_incidents_incident_sub_type_id ON "core"."incidents" (incident_sub_type_id);
CREATE INDEX idx_incidents_incident_status ON "core"."incidents" (incident_status);
CREATE INDEX idx_incidents_state ON "core"."incidents" (state);
CREATE INDEX idx_incidents_started_at ON "core"."incidents" (started_at);
CREATE INDEX idx_incidents_ended_at ON "core"."incidents" (ended_at);
CREATE INDEX idx_incidents_workspace_id ON "core"."incidents" (workspace_id);
CREATE INDEX idx_incidents_incident_command_team ON "core"."incidents" (incident_command_team);
CREATE INDEX idx_incidents_is_public ON "core"."incidents" (is_public);
CREATE INDEX idx_incidents_parent_incident_id ON "core"."incidents" (parent_incident_id);
CREATE INDEX idx_incidents_created_by ON "core"."incidents" (created_by);
CREATE INDEX idx_incidents_updated_by ON "core"."incidents" (updated_by);
CREATE INDEX idx_incidents_created_at ON "core"."incidents" (created_at);
CREATE INDEX idx_incidents_updated_at ON "core"."incidents" (updated_at);
CREATE INDEX idx_incidents_deleted_at ON "core"."incidents" (deleted_at);
CREATE INDEX idx_incidents_geom ON "core"."incidents" USING GIST (geom);

CREATE OR REPLACE FUNCTION "core".trigger_incidents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incidents_updated_at
    BEFORE UPDATE ON "core"."incidents"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incidents_updated_at();