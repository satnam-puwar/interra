
CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_id UUID NOT NULL,
    permission_key VARCHAR NOT NULL UNIQUE,
    permission_name VARCHAR NOT NULL,
    description TEXT,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE permissions 
ADD CONSTRAINT fk_permissions_module_id 
FOREIGN KEY (module_id) REFERENCES module (id) ON DELETE CASCADE;

ALTER TABLE permissions 
ADD CONSTRAINT fk_permissions_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


CREATE INDEX idx_permissions_key ON permissions (permission_key);
CREATE INDEX idx_permissions_name ON permissions (permission_name);
CREATE INDEX idx_permissions_module_id ON permissions (module_id);
CREATE INDEX idx_permissions_created_by ON permissions (created_by);
CREATE INDEX idx_permissions_created_at ON permissions (created_at);
CREATE INDEX idx_permissions_updated_at ON permissions (updated_at);


CREATE TRIGGER trigger_permissions_updated_at
    BEFORE UPDATE ON permissions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();