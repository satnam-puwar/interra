CREATE TABLE IF NOT EXISTS "incident"."incident_perimeters" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    affected_area DOUBLE PRECISION,
    affected_area_unit_of_measure TEXT,
    geom GEOMETRY(Polygon, 4326),
    incident_id UUID REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_perimeters_tenant_id ON "incident"."incident_perimeters" (tenant_id);
CREATE INDEX idx_incident_perimeters_incident_id ON "incident"."incident_perimeters" (incident_id);
CREATE INDEX idx_incident_perimeters_active ON "incident"."incident_perimeters" (active);
CREATE INDEX idx_incident_perimeters_created_at ON "incident"."incident_perimeters" (created_at);
CREATE INDEX idx_incident_perimeters_deleted_at ON "incident"."incident_perimeters" (deleted_at);
CREATE INDEX idx_incident_perimeters_geom ON "incident"."incident_perimeters" USING GIST (geom);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_perimeters_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_perimeters_updated_at
    BEFORE UPDATE ON "incident"."incident_perimeters"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_perimeters_updated_at();