CREATE TABLE IF NOT EXISTS "core"."resource_url" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES "core"."incidents"(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    link TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_resource_url_incident_id ON "core"."resource_url" (incident_id);
CREATE INDEX idx_resource_url_name ON "core"."resource_url" (name);
CREATE INDEX idx_resource_url_created_by ON "core"."resource_url" (created_by);
CREATE INDEX idx_resource_url_updated_by ON "core"."resource_url" (updated_by);
CREATE INDEX idx_resource_url_created_at ON "core"."resource_url" (created_at);
CREATE INDEX idx_resource_url_updated_at ON "core"."resource_url" (updated_at);
CREATE INDEX idx_resource_url_deleted_at ON "core"."resource_url" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_resource_url_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_resource_url_updated_at
    BEFORE UPDATE ON "core"."resource_url"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_resource_url_updated_at();
