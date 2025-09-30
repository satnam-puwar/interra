CREATE TABLE IF NOT EXISTS "core"."resource_categories" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    value TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_resource_categories_value ON "core"."resource_categories" (value);
CREATE INDEX idx_resource_categories_created_by ON "core"."resource_categories" (created_by);
CREATE INDEX idx_resource_categories_updated_by ON "core"."resource_categories" (updated_by);
CREATE INDEX idx_resource_categories_created_at ON "core"."resource_categories" (created_at);
CREATE INDEX idx_resource_categories_updated_at ON "core"."resource_categories" (updated_at);
CREATE INDEX idx_resource_categories_deleted_at ON "core"."resource_categories" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_resource_categories_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_resource_categories_updated_at
    BEFORE UPDATE ON "core"."resource_categories"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_resource_categories_updated_at();