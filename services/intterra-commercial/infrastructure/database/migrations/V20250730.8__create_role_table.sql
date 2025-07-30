

CREATE TABLE role (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID,
    role_name VARCHAR NOT NULL UNIQUE,
    description TEXT,
    is_system_application_role BOOLEAN DEFAULT TRUE,
    is_default BOOLEAN DEFAULT TRUE,
    is_custom BOOLEAN DEFAULT FALSE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE role 
ADD CONSTRAINT fk_role_tenant_id 
FOREIGN KEY (tenant_id) REFERENCES tenant (id) ON DELETE CASCADE;

ALTER TABLE role 
ADD CONSTRAINT fk_role_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


CREATE INDEX idx_role_name ON role (role_name);
CREATE INDEX idx_role_tenant_id ON role (tenant_id);
CREATE INDEX idx_role_is_system_application_role ON role (is_system_application_role);
CREATE INDEX idx_role_is_default ON role (is_default);
CREATE INDEX idx_role_is_custom ON role (is_custom);
CREATE INDEX idx_role_created_by ON role (created_by);
CREATE INDEX idx_role_created_at ON role (created_at);
CREATE INDEX idx_role_updated_at ON role (updated_at);


CREATE TRIGGER trigger_role_updated_at
    BEFORE UPDATE ON role
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();