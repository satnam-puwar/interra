

CREATE TABLE tenant_module_mapping (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    module_id UUID NOT NULL,
    enable_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    enable_by UUID,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE tenant_module_mapping 
ADD CONSTRAINT fk_tenant_module_tenant_id 
FOREIGN KEY (tenant_id) REFERENCES tenant (id) ON DELETE CASCADE;

ALTER TABLE tenant_module_mapping 
ADD CONSTRAINT fk_tenant_module_module_id 
FOREIGN KEY (module_id) REFERENCES module (id) ON DELETE CASCADE;

ALTER TABLE tenant_module_mapping 
ADD CONSTRAINT fk_tenant_module_enable_by 
FOREIGN KEY (enable_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE tenant_module_mapping 
ADD CONSTRAINT fk_tenant_module_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


ALTER TABLE tenant_module_mapping 
ADD CONSTRAINT uk_tenant_module_mapping 
UNIQUE (tenant_id, module_id);


CREATE INDEX idx_tenant_module_tenant_id ON tenant_module_mapping (tenant_id);
CREATE INDEX idx_tenant_module_module_id ON tenant_module_mapping (module_id);
CREATE INDEX idx_tenant_module_is_active ON tenant_module_mapping (is_active);
CREATE INDEX idx_tenant_module_enable_by ON tenant_module_mapping (enable_by);
CREATE INDEX idx_tenant_module_created_by ON tenant_module_mapping (created_by);
CREATE INDEX idx_tenant_module_created_at ON tenant_module_mapping (created_at);
CREATE INDEX idx_tenant_module_updated_at ON tenant_module_mapping (updated_at);


CREATE TRIGGER trigger_tenant_module_mapping_updated_at
    BEFORE UPDATE ON tenant_module_mapping
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();