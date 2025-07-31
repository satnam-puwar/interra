CREATE TABLE IF NOT EXISTS "identity"."modules" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    is_core_module BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_modules_name ON "identity"."modules" (name);
CREATE INDEX idx_modules_is_active ON "identity"."modules" (is_active);
CREATE INDEX idx_modules_created_by ON "identity"."modules" (created_by);
CREATE INDEX idx_modules_created_at ON "identity"."modules" (created_at);
CREATE INDEX idx_modules_updated_at ON "identity"."modules" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_modules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_modules_updated_at
    BEFORE UPDATE ON "identity"."modules"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_modules_updated_at();