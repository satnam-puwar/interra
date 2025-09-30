CREATE TABLE IF NOT EXISTS "public_app"."incidents" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    agency TEXT NOT NULL,
    status TEXT,
    name TEXT NOT NULL,
    description TEXT,
    hyperlinks JSONB,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    location_name TEXT,
    geom GEOMETRY(POINT, 4326),
    incident_type JSONB,
    incident_sub_type JSONB,
    incident_status JSONB,
    state JSONB,
    counties TEXT[],
    counties_norm JSONB,
    command_team JSONB,
    agencies JSONB,
    radio_channels JSONB,
    perimeter JSONB,
    metadata JSONB,
    assigned_resources JSONB,
    community_impact JSONB,
    evacuation_orders JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_public_app_incidents_tenant_id ON "public_app"."incidents" (tenant_id);
CREATE INDEX idx_public_app_incidents_agency ON "public_app"."incidents" (agency);
CREATE INDEX idx_public_app_incidents_status ON "public_app"."incidents" (status);
CREATE INDEX idx_public_app_incidents_started_at ON "public_app"."incidents" (started_at);
CREATE INDEX idx_public_app_incidents_ended_at ON "public_app"."incidents" (ended_at);
CREATE INDEX idx_public_app_incidents_created_by ON "public_app"."incidents" (created_by);
CREATE INDEX idx_public_app_incidents_updated_by ON "public_app"."incidents" (updated_by);
CREATE INDEX idx_public_app_incidents_created_at ON "public_app"."incidents" (created_at);
CREATE INDEX idx_public_app_incidents_updated_at ON "public_app"."incidents" (updated_at);
CREATE INDEX idx_public_app_incidents_deleted_at ON "public_app"."incidents" (deleted_at);
CREATE INDEX idx_public_app_incidents_geom ON "public_app"."incidents" USING GIST (geom);

CREATE OR REPLACE FUNCTION "public_app".trigger_incidents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incidents_updated_at
    BEFORE UPDATE ON "public_app"."incidents"
    FOR EACH ROW
    EXECUTE FUNCTION "public_app".trigger_incidents_updated_at();