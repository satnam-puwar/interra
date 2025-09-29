CREATE TABLE IF NOT EXISTS "core"."incident_perimeters" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "core"."incidents"(id) ON DELETE CASCADE,
    active BOOLEAN DEFAULT TRUE,
    affected_area DOUBLE PRECISION,
    affected_area_unit_of_measure TEXT,
    geom GEOMETRY(POLYGON, 4326),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_perimeters_tenant_id ON "core"."incident_perimeters" (tenant_id);
CREATE INDEX idx_incident_perimeters_incident_id ON "core"."incident_perimeters" (incident_id);
CREATE INDEX idx_incident_perimeters_active ON "core"."incident_perimeters" (active);
CREATE INDEX idx_incident_perimeters_created_by ON "core"."incident_perimeters" (created_by);
CREATE INDEX idx_incident_perimeters_updated_by ON "core"."incident_perimeters" (updated_by);
CREATE INDEX idx_incident_perimeters_created_at ON "core"."incident_perimeters" (created_at);
CREATE INDEX idx_incident_perimeters_updated_at ON "core"."incident_perimeters" (updated_at);
CREATE INDEX idx_incident_perimeters_deleted_at ON "core"."incident_perimeters" (deleted_at);
CREATE INDEX idx_incident_perimeters_geom ON "core"."incident_perimeters" USING GIST (geom);

CREATE OR REPLACE FUNCTION "core".trigger_incident_perimeters_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_perimeters_updated_at
    BEFORE UPDATE ON "core"."incident_perimeters"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_perimeters_updated_at();