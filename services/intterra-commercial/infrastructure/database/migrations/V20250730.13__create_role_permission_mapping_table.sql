

CREATE TABLE role_permission_mapping (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role_id UUID NOT NULL,
    permission_id UUID NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assign_by UUID,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE role_permission_mapping 
ADD CONSTRAINT fk_role_permission_role_id 
FOREIGN KEY (role_id) REFERENCES role (id) ON DELETE CASCADE;

ALTER TABLE role_permission_mapping 
ADD CONSTRAINT fk_role_permission_permission_id 
FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE;

ALTER TABLE role_permission_mapping 
ADD CONSTRAINT fk_role_permission_assign_by 
FOREIGN KEY (assign_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE role_permission_mapping 
ADD CONSTRAINT fk_role_permission_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE role_permission_mapping 
ADD CONSTRAINT uk_role_permission_mapping 
UNIQUE (role_id, permission_id);


CREATE INDEX idx_role_permission_role_id ON role_permission_mapping (role_id);
CREATE INDEX idx_role_permission_permission_id ON role_permission_mapping (permission_id);
CREATE INDEX idx_role_permission_assign_by ON role_permission_mapping (assign_by);
CREATE INDEX idx_role_permission_assigned_at ON role_permission_mapping (assigned_at);
CREATE INDEX idx_role_permission_created_by ON role_permission_mapping (created_by);
CREATE INDEX idx_role_permission_created_at ON role_permission_mapping (created_at);
CREATE INDEX idx_role_permission_updated_at ON role_permission_mapping (updated_at);

CREATE TRIGGER trigger_role_permission_mapping_updated_at
    BEFORE UPDATE ON role_permission_mapping
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();