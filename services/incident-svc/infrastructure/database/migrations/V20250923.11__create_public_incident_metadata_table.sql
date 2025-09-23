CREATE TABLE IF NOT EXISTS "incident"."public_incident_metadata" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    description TEXT,
    hyperlinks JSONB[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_public_incident_metadata_tenant_id ON "incident"."public_incident_metadata" (tenant_id);
CREATE INDEX idx_public_incident_metadata_incident_id ON "incident"."public_incident_metadata" (incident_id);
CREATE INDEX idx_public_incident_metadata_created_at ON "incident"."public_incident_metadata" (created_at);
CREATE INDEX idx_public_incident_metadata_deleted_at ON "incident"."public_incident_metadata" (deleted_at);
CREATE UNIQUE INDEX idx_public_incident_metadata_unique ON "incident"."public_incident_metadata" (incident_id) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION "incident".trigger_public_incident_metadata_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_public_incident_metadata_updated_at
    BEFORE UPDATE ON "incident"."public_incident_metadata"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_public_incident_metadata_updated_at();