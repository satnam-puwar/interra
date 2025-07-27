

CREATE TABLE groups_role_mapping (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL,
    role_id UUID NOT NULL,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE groups_role_mapping 
ADD CONSTRAINT fk_groups_role_group_id 
FOREIGN KEY (group_id) REFERENCES groups (id) ON DELETE CASCADE;

ALTER TABLE groups_role_mapping 
ADD CONSTRAINT fk_groups_role_role_id 
FOREIGN KEY (role_id) REFERENCES role (id) ON DELETE CASCADE;

ALTER TABLE groups_role_mapping 
ADD CONSTRAINT fk_groups_role_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE groups_role_mapping 
ADD CONSTRAINT uk_groups_role_mapping 
UNIQUE (group_id, role_id);


CREATE INDEX idx_groups_role_group_id ON groups_role_mapping (group_id);
CREATE INDEX idx_groups_role_role_id ON groups_role_mapping (role_id);
CREATE INDEX idx_groups_role_created_by ON groups_role_mapping (created_by);
CREATE INDEX idx_groups_role_created_at ON groups_role_mapping (created_at);
CREATE INDEX idx_groups_role_updated_at ON groups_role_mapping (updated_at);

CREATE TRIGGER trigger_groups_role_mapping_updated_at
    BEFORE UPDATE ON groups_role_mapping
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();