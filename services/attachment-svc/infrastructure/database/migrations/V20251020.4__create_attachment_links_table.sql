CREATE TABLE IF NOT EXISTS "attachment"."attachment_links" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    attachment_id UUID NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    modified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    modified_by UUID NOT NULL,
    version INT NOT NULL DEFAULT 1,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    
    CONSTRAINT fk_attachment_links_attachment
        FOREIGN KEY (attachment_id) 
        REFERENCES "attachment"."attachments" (id)
        ON DELETE RESTRICT
);

-- Indexes for optimal query performance
CREATE INDEX idx_attachment_links_tenant_entity ON "attachment"."attachment_links" (tenant_id, entity_type, entity_id);
CREATE INDEX idx_attachment_links_attachment_deleted ON "attachment"."attachment_links" (attachment_id, deleted);
CREATE INDEX idx_attachment_links_tenant_date ON "attachment"."attachment_links" (tenant_id, created_at DESC);
CREATE INDEX idx_attachment_links_entity_type ON "attachment"."attachment_links" (entity_type);
CREATE INDEX idx_attachment_links_entity ON "attachment"."attachment_links" (entity_type, entity_id);
CREATE INDEX idx_attachment_links_created_by ON "attachment"."attachment_links" (created_by);

-- GIN index for JSONB metadata queries
CREATE INDEX idx_attachment_links_metadata_gin ON "attachment"."attachment_links" USING GIN (metadata) WHERE metadata IS NOT NULL;

-- Trigger to update modified_at timestamp
CREATE OR REPLACE FUNCTION "attachment".trigger_attachment_links_modified_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.modified_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_attachment_links_modified_at
    BEFORE UPDATE ON "attachment"."attachment_links"
    FOR EACH ROW
    EXECUTE FUNCTION "attachment".trigger_attachment_links_modified_at();
