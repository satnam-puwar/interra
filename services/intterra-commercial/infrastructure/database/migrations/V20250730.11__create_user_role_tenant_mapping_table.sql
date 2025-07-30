
CREATE TABLE user_role_tenant_mapping (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    role_id UUID NOT NULL,
    tenant_id UUID,
    is_active BOOLEAN DEFAULT TRUE,
    expire_at TIMESTAMP,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE user_role_tenant_mapping 
ADD CONSTRAINT fk_user_role_tenant_user_id 
FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE;

ALTER TABLE user_role_tenant_mapping 
ADD CONSTRAINT fk_user_role_tenant_role_id 
FOREIGN KEY (role_id) REFERENCES role (id) ON DELETE CASCADE;

ALTER TABLE user_role_tenant_mapping 
ADD CONSTRAINT fk_user_role_tenant_tenant_id 
FOREIGN KEY (tenant_id) REFERENCES tenant (id) ON DELETE CASCADE;

ALTER TABLE user_role_tenant_mapping 
ADD CONSTRAINT fk_user_role_tenant_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


ALTER TABLE user_role_tenant_mapping 
ADD CONSTRAINT uk_user_role_tenant_mapping 
UNIQUE (user_id, role_id, tenant_id);


CREATE INDEX idx_user_role_tenant_user_id ON user_role_tenant_mapping (user_id);
CREATE INDEX idx_user_role_tenant_role_id ON user_role_tenant_mapping (role_id);
CREATE INDEX idx_user_role_tenant_tenant_id ON user_role_tenant_mapping (tenant_id);
CREATE INDEX idx_user_role_tenant_is_active ON user_role_tenant_mapping (is_active);
CREATE INDEX idx_user_role_tenant_expire_at ON user_role_tenant_mapping (expire_at);
CREATE INDEX idx_user_role_tenant_created_by ON user_role_tenant_mapping (created_by);
CREATE INDEX idx_user_role_tenant_created_at ON user_role_tenant_mapping (created_at);
CREATE INDEX idx_user_role_tenant_updated_at ON user_role_tenant_mapping (updated_at);


CREATE TRIGGER trigger_user_role_tenant_mapping_updated_at
    BEFORE UPDATE ON user_role_tenant_mapping
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();