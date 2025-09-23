CREATE TABLE IF NOT EXISTS "incident"."incident_community_impact" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    structures_threatened INTEGER,
    structures_damaged INTEGER,
    structures_destroyed INTEGER,
    civilian_injuries INTEGER,
    civilian_fatalities INTEGER,
    firefighter_injuries INTEGER,
    firefighter_fatalities INTEGER,
    impacted_population INTEGER,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_community_impact_tenant_id ON "incident"."incident_community_impact" (tenant_id);
CREATE INDEX idx_incident_community_impact_incident_id ON "incident"."incident_community_impact" (incident_id);
CREATE INDEX idx_incident_community_impact_created_at ON "incident"."incident_community_impact" (created_at);
CREATE INDEX idx_incident_community_impact_deleted_at ON "incident"."incident_community_impact" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_community_impact_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_community_impact_updated_at
    BEFORE UPDATE ON "incident"."incident_community_impact"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_community_impact_updated_at();