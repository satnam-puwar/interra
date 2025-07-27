

CREATE TABLE groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    group_name VARCHAR NOT NULL,
    group_description TEXT,
    group_settings JSONB,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE groups 
ADD CONSTRAINT fk_groups_tenant_id 
FOREIGN KEY (tenant_id) REFERENCES tenant (id) ON DELETE CASCADE;

ALTER TABLE groups 
ADD CONSTRAINT fk_groups_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE groups 
ADD CONSTRAINT uk_groups_name_tenant 
UNIQUE (group_name, tenant_id);


CREATE INDEX idx_groups_name ON groups (group_name);
CREATE INDEX idx_groups_tenant_id ON groups (tenant_id);
CREATE INDEX idx_groups_created_by ON groups (created_by);
CREATE INDEX idx_groups_settings ON groups USING GIN (group_settings);
CREATE INDEX idx_groups_created_at ON groups (created_at);
CREATE INDEX idx_groups_updated_at ON groups (updated_at);


CREATE TRIGGER trigger_groups_updated_at
    BEFORE UPDATE ON groups
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();