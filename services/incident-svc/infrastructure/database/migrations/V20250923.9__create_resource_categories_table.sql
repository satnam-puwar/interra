CREATE TABLE IF NOT EXISTS "incident"."resource_categories" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "value" TEXT NOT NULL,
    description TEXT,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_resource_categories_value ON "incident"."resource_categories" ("value");
CREATE INDEX idx_resource_categories_created_at ON "incident"."resource_categories" (created_at);
CREATE INDEX idx_resource_categories_deleted_at ON "incident"."resource_categories" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_resource_categories_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_resource_categories_updated_at
    BEFORE UPDATE ON "incident"."resource_categories"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_resource_categories_updated_at();