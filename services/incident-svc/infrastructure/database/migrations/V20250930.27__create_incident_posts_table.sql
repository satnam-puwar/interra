CREATE TABLE IF NOT EXISTS "public_app"."incident_posts" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "public_app"."incidents"(id),
    type UUID REFERENCES "public_app"."incident_post_types"(id),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_posts_tenant_id ON "public_app"."incident_posts" (tenant_id);
CREATE INDEX idx_incident_posts_incident_id ON "public_app"."incident_posts" (incident_id);
CREATE INDEX idx_incident_posts_type ON "public_app"."incident_posts" (type);
CREATE INDEX idx_incident_posts_created_by ON "public_app"."incident_posts" (created_by);
CREATE INDEX idx_incident_posts_updated_by ON "public_app"."incident_posts" (updated_by);
CREATE INDEX idx_incident_posts_created_at ON "public_app"."incident_posts" (created_at);
CREATE INDEX idx_incident_posts_updated_at ON "public_app"."incident_posts" (updated_at);
CREATE INDEX idx_incident_posts_deleted_at ON "public_app"."incident_posts" (deleted_at);

CREATE OR REPLACE FUNCTION "public_app".trigger_incident_posts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_posts_updated_at
    BEFORE UPDATE ON "public_app"."incident_posts"
    FOR EACH ROW
    EXECUTE FUNCTION "public_app".trigger_incident_posts_updated_at();