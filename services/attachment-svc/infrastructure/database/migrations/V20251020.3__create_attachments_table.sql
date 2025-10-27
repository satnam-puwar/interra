CREATE TABLE IF NOT EXISTS "attachment"."attachments" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    storage_uri TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_description TEXT,
    file_size BIGINT NOT NULL,
    file_hash TEXT NOT NULL,
    content_type TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    version INT NOT NULL DEFAULT 1,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Indexes for optimal query performance
CREATE INDEX idx_attachments_tenant_date ON "attachment"."attachments" (tenant_id, created_at DESC);
CREATE INDEX idx_attachments_tenant_deleted ON "attachment"."attachments" (tenant_id, is_deleted) WHERE is_deleted = FALSE;
CREATE INDEX idx_attachments_file_hash ON "attachment"."attachments" (file_hash);
CREATE INDEX idx_attachments_content_type ON "attachment"."attachments" (content_type);
CREATE INDEX idx_attachments_created_by ON "attachment"."attachments" (created_by);
CREATE INDEX idx_attachments_size_type ON "attachment"."attachments" (file_size, content_type);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION "attachment".trigger_attachments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_attachments_updated_at
    BEFORE UPDATE ON "attachment"."attachments"
    FOR EACH ROW
    EXECUTE FUNCTION "attachment".trigger_attachments_updated_at();
