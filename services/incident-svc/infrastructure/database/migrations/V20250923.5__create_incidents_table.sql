CREATE TABLE IF NOT EXISTS "incident"."incidents" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    "name" TEXT NOT NULL,
    description TEXT,
    incident_type_id UUID NOT NULL REFERENCES "incident"."incident_type"(id),
    incident_sub_type_id UUID REFERENCES "incident"."incident_sub_type"(id),
    incident_status UUID NOT NULL REFERENCES "incident"."incident_status"(id),
    "state" CHAR(2) NOT NULL,
    counties TEXT[],
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    workspace_id UUID,
    incident_command_team UUID REFERENCES "incident"."command_teams"(id),
    admin_units TEXT[],
    location_description TEXT,
    geom GEOMETRY(Point, 4326),
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    has_attachments BOOLEAN NOT NULL DEFAULT FALSE,
    parent_incident_id UUID REFERENCES "incident"."incidents"(id),
    hyperlinks JSONB[]
);

-- Core indexes
CREATE INDEX idx_incidents_tenant_id ON "incident"."incidents" (tenant_id);
CREATE INDEX idx_incidents_incident_type_id ON "incident"."incidents" (incident_type_id);
CREATE INDEX idx_incidents_incident_sub_type_id ON "incident"."incidents" (incident_sub_type_id);
CREATE INDEX idx_incidents_incident_status ON "incident"."incidents" (incident_status);
CREATE INDEX idx_incidents_state ON "incident"."incidents" ("state");
CREATE INDEX idx_incidents_started_at ON "incident"."incidents" (started_at);
CREATE INDEX idx_incidents_ended_at ON "incident"."incidents" (ended_at);
CREATE INDEX idx_incidents_is_public ON "incident"."incidents" (is_public);
CREATE INDEX idx_incidents_parent_incident_id ON "incident"."incidents" (parent_incident_id);
CREATE INDEX idx_incidents_created_at ON "incident"."incidents" (created_at);
CREATE INDEX idx_incidents_deleted_at ON "incident"."incidents" (deleted_at);

-- Spatial index for geometry column
CREATE INDEX idx_incidents_geom ON "incident"."incidents" USING GIST (geom);

-- Text search indexes
CREATE INDEX idx_incidents_name ON "incident"."incidents" USING GIN (to_tsvector('english', "name"));
CREATE INDEX idx_incidents_description ON "incident"."incidents" USING GIN (to_tsvector('english', description));

-- Array indexes
CREATE INDEX idx_incidents_counties ON "incident"."incidents" USING GIN (counties);
CREATE INDEX idx_incidents_admin_units ON "incident"."incidents" USING GIN (admin_units);

-- Composite indexes for common queries
CREATE INDEX idx_incidents_tenant_status_started ON "incident"."incidents" (tenant_id, incident_status, started_at);
CREATE INDEX idx_incidents_tenant_type_started ON "incident"."incidents" (tenant_id, incident_type_id, started_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incidents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incidents_updated_at
    BEFORE UPDATE ON "incident"."incidents"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incidents_updated_at();