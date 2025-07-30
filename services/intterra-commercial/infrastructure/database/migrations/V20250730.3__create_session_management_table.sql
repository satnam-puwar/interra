

CREATE TABLE session_management (
    session_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    session_token VARCHAR NOT NULL,
    ip_address VARCHAR,
    user_agent VARCHAR,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expire_at TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    device_fingerprint VARCHAR
);


ALTER TABLE session_management 
ADD CONSTRAINT fk_session_user_id 
FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE;

CREATE INDEX idx_session_user_id ON session_management (user_id);
CREATE INDEX idx_session_token ON session_management (session_token);
CREATE INDEX idx_session_is_active ON session_management (is_active);
CREATE INDEX idx_session_expire_at ON session_management (expire_at);
CREATE INDEX idx_session_last_activity ON session_management (last_activity);
CREATE INDEX idx_session_created_at ON session_management (created_at);
CREATE INDEX idx_session_updated_at ON session_management (updated_at);

CREATE TRIGGER trigger_session_management_updated_at
    BEFORE UPDATE ON session_management
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();