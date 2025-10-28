CREATE TABLE IF NOT EXISTS 'identity'.'jurisdiction_types' (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    parent_id UUID NULL,
    code TEXT
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_parent
        FOREIGN KEY (parent_id)
        REFERENCES jurisdiction_types (id)
        ON DELETE RESTRICT -- Prevents deleting a parent if children exist
        ON UPDATE CASCADE  -- Updates children's parent_id if a parent's id changes
);

CREATE INDEX idx_jurisdiction_types_parent ON 'identity'.'jurisdiction_types'(parent_id);