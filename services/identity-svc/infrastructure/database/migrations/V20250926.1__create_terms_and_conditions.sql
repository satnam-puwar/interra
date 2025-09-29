-- Create Terms and Conditions table (language-agnostic)
CREATE TABLE IF NOT EXISTS "identity"."terms_and_conditions" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    effective_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_active BOOLEAN DEFAULT TRUE,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create Terms and Conditions Translations table
CREATE TABLE IF NOT EXISTS "identity"."terms_and_conditions_translations" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    terms_and_conditions_id UUID NOT NULL REFERENCES "identity"."terms_and_conditions"(id) ON DELETE CASCADE,
    locale TEXT NOT NULL DEFAULT 'en',
    title TEXT NOT NULL,
    body_html TEXT NOT NULL,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(terms_and_conditions_id, locale)
);

-- Create indexes for Terms and Conditions
CREATE INDEX idx_terms_and_conditions_tenant_id ON "identity"."terms_and_conditions" (tenant_id);
CREATE INDEX idx_terms_and_conditions_effective_at ON "identity"."terms_and_conditions" (effective_at);
CREATE INDEX idx_terms_and_conditions_is_active ON "identity"."terms_and_conditions" (is_active);
CREATE INDEX idx_terms_and_conditions_is_deleted ON "identity"."terms_and_conditions" (is_deleted);
CREATE INDEX idx_terms_and_conditions_tenant_active ON "identity"."terms_and_conditions" (tenant_id, is_active, effective_at);

-- Create indexes for Terms and Conditions Translations
CREATE INDEX idx_terms_and_conditions_translations_terms_id ON "identity"."terms_and_conditions_translations" (terms_and_conditions_id);
CREATE INDEX idx_terms_and_conditions_translations_locale ON "identity"."terms_and_conditions_translations" (locale);
CREATE INDEX idx_terms_and_conditions_translations_terms_locale ON "identity"."terms_and_conditions_translations" (terms_and_conditions_id, locale);

-- Create updated_at trigger for Terms and Conditions
CREATE OR REPLACE FUNCTION "identity".trigger_terms_and_conditions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_terms_and_conditions_updated_at
    BEFORE UPDATE ON "identity"."terms_and_conditions"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_terms_and_conditions_updated_at();

-- Create updated_at trigger for Terms and Conditions Translations
CREATE OR REPLACE FUNCTION "identity".trigger_terms_and_conditions_translations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_terms_and_conditions_translations_updated_at
    BEFORE UPDATE ON "identity"."terms_and_conditions_translations"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_terms_and_conditions_translations_updated_at();

-- Create Tenant T&C Settings table
CREATE TABLE IF NOT EXISTS "identity"."tenant_tnc_settings" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    is_enabled BOOLEAN DEFAULT TRUE,
    last_updated_by UUID,
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes for Tenant T&C Settings
CREATE UNIQUE INDEX idx_tenant_tnc_settings_tenant_id ON "identity"."tenant_tnc_settings" (tenant_id);
CREATE INDEX idx_tenant_tnc_settings_is_enabled ON "identity"."tenant_tnc_settings" (is_enabled);

-- Create updated_at trigger for Tenant T&C Settings
CREATE OR REPLACE FUNCTION "identity".trigger_tenant_tnc_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_tenant_tnc_settings_updated_at
    BEFORE UPDATE ON "identity"."tenant_tnc_settings"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_tenant_tnc_settings_updated_at();
