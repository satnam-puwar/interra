

CREATE TABLE module (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR NOT NULL UNIQUE,
    description TEXT,
    is_core_module BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE module 
ADD CONSTRAINT fk_module_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;

CREATE INDEX idx_module_name ON module (name);
CREATE INDEX idx_module_is_active ON module (is_active);
CREATE INDEX idx_module_is_core_module ON module (is_core_module);
CREATE INDEX idx_module_created_by ON module (created_by);
CREATE INDEX idx_module_created_at ON module (created_at);
CREATE INDEX idx_module_updated_at ON module (updated_at);

CREATE TRIGGER trigger_module_updated_at
    BEFORE UPDATE ON module
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();