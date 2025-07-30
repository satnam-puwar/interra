

CREATE TABLE "user" (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    auth_id UUID NOT NULL,
    first_name VARCHAR,
    middle_name VARCHAR,
    last_name VARCHAR ,
    email VARCHAR NOT NULL,
    username VARCHAR NOT NULL,
    mfa_name VARCHAR,
    mfa_enable BOOLEAN DEFAULT FALSE,
    is_system_application_user BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "user" ADD CONSTRAINT uk_user_email_username UNIQUE (email, username);


CREATE INDEX idx_user_auth_id ON "user" (auth_id);
CREATE INDEX idx_user_email ON "user" (email);
CREATE INDEX idx_user_username ON "user" (username);
CREATE INDEX idx_user_is_active ON "user" (is_active);
CREATE INDEX idx_user_created_by ON "user" (created_by);
CREATE INDEX idx_user_created_at ON "user" (created_at);
CREATE INDEX idx_user_updated_at ON "user" (updated_at);

CREATE TRIGGER trigger_user_updated_at
    BEFORE UPDATE ON "user"
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();