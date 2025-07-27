

CREATE TABLE policy (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    policy_name VARCHAR NOT NULL,
    policy_config JSONB,
    policy_description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE policy 
ADD CONSTRAINT fk_policy_tenant_id 
FOREIGN KEY (tenant_id) REFERENCES tenant (id) ON DELETE CASCADE;

ALTER TABLE policy 
ADD CONSTRAINT fk_policy_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


ALTER TABLE policy 
ADD CONSTRAINT uk_policy_name_tenant 
UNIQUE (policy_name, tenant_id);


CREATE INDEX idx_policy_tenant_id ON policy (tenant_id);
CREATE INDEX idx_policy_name ON policy (policy_name);
CREATE INDEX idx_policy_is_active ON policy (is_active);
CREATE INDEX idx_policy_created_by ON policy (created_by);
CREATE INDEX idx_policy_config ON policy USING GIN (policy_config);
CREATE INDEX idx_policy_created_at ON policy (created_at);
CREATE INDEX idx_policy_updated_at ON policy (updated_at);


CREATE TRIGGER trigger_policy_updated_at
    BEFORE UPDATE ON policy
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();