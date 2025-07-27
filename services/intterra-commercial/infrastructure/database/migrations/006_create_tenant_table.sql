CREATE TABLE tenant (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_name VARCHAR NOT NULL UNIQUE,
    contact_email VARCHAR,
    address TEXT,
    phone_number VARCHAR,
    default_region VARCHAR,
    storage_location VARCHAR,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE tenant 
ADD CONSTRAINT fk_tenant_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;

CREATE INDEX idx_tenant_name ON tenant (tenant_name);
CREATE INDEX idx_tenant_contact_email ON tenant (contact_email);
CREATE INDEX idx_tenant_default_region ON tenant (default_region);
CREATE INDEX idx_tenant_created_by ON tenant (created_by);
CREATE INDEX idx_tenant_created_at ON tenant (created_at);
CREATE INDEX idx_tenant_updated_at ON tenant (updated_at);


CREATE TRIGGER trigger_tenant_updated_at
    BEFORE UPDATE ON tenant
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();