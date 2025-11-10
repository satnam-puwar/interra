CREATE TABLE IF NOT EXISTS "cad_core"."region_type" (
 "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id"),
 "title" text NOT NULL, -- note:'JURISDICTION, BATTALION, COUNCIL_DISTRICT, DISTRICT, DIVISION, FIRST_DUE, OTHER'
 "description" text,
 "active" boolean default true,
 "region_type_parent" UUID REFERENCES "cad_core"."region_type"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "created_by" UUID NOT NULL,
 "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_by" UUID NOT NULL,
 "is_deleted" Boolean NOT NULL DEFAULT FALSE,
 -- Add a table level check that the title should be one of the predefined values
    CONSTRAINT chk_region_type_title CHECK (title IN ('JURISDICTION', 'BATTALION', 'COUNCIL_DISTRICT', 'DISTRICT', 'DIVISION', 'FIRST_DUE', 'OTHER'))
);

CREATE INDEX IF NOT EXISTS idx_region_types_parent ON "cad_core"."region_type"(region_type_parent);
CREATE INDEX IF NOT EXISTS idx_region_types_tenant ON "cad_core"."region_type"(tenant_id);

CREATE OR REPLACE FUNCTION "cad_core".trigger_region_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_region_types_updated_at
    BEFORE UPDATE ON "cad_core"."region_type"
    FOR EACH ROW
    EXECUTE FUNCTION "cad_core".trigger_region_types_updated_at();