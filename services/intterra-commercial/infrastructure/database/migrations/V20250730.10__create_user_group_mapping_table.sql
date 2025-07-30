

CREATE TABLE user_group_mapping (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    group_id UUID NOT NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assigned_by UUID,
    created_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE user_group_mapping 
ADD CONSTRAINT fk_user_group_user_id 
FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE;

ALTER TABLE user_group_mapping 
ADD CONSTRAINT fk_user_group_group_id 
FOREIGN KEY (group_id) REFERENCES groups (id) ON DELETE CASCADE;

ALTER TABLE user_group_mapping 
ADD CONSTRAINT fk_user_group_assigned_by 
FOREIGN KEY (assigned_by) REFERENCES "user" (id) ON DELETE SET NULL;

ALTER TABLE user_group_mapping 
ADD CONSTRAINT fk_user_group_created_by 
FOREIGN KEY (created_by) REFERENCES "user" (id) ON DELETE SET NULL;


ALTER TABLE user_group_mapping 
ADD CONSTRAINT uk_user_group_mapping 
UNIQUE (user_id, group_id);


CREATE INDEX idx_user_group_user_id ON user_group_mapping (user_id);
CREATE INDEX idx_user_group_group_id ON user_group_mapping (group_id);
CREATE INDEX idx_user_group_assigned_by ON user_group_mapping (assigned_by);
CREATE INDEX idx_user_group_joined_at ON user_group_mapping (joined_at);
CREATE INDEX idx_user_group_created_by ON user_group_mapping (created_by);
CREATE INDEX idx_user_group_created_at ON user_group_mapping (created_at);
CREATE INDEX idx_user_group_updated_at ON user_group_mapping (updated_at);

CREATE TRIGGER trigger_user_group_mapping_updated_at
    BEFORE UPDATE ON user_group_mapping
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();