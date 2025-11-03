CREATE TABLE IF NOT EXISTS "core"."geometry_style"(
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "style_json" JSONB NOT NULL,
  "deleted" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_geometry_style_tenant_id ON "core"."geometry_style" ("tenant_id");

CREATE OR REPLACE FUNCTION "core".trigger_geometry_style_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_geometry_style_updated_at
BEFORE UPDATE ON "core"."geometry_style"
FOR EACH ROW
EXECUTE FUNCTION "core".trigger_geometry_style_updated_at();
