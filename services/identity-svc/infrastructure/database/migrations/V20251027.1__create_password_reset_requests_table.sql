-- Create password_reset_requests table for tracking admin-initiated password resets
CREATE TABLE identity.password_reset_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    initiated_by UUID NOT NULL,
    status VARCHAR(50) NOT NULL CHECK (status IN ('success', 'failed', 'user_inactive', 'user_not_found')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMP,
    
    CONSTRAINT fk_password_reset_requests_user FOREIGN KEY (user_id) REFERENCES identity.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_requests_initiator FOREIGN KEY (initiated_by) REFERENCES identity.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_requests_created_by FOREIGN KEY (created_by) REFERENCES identity.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_requests_updated_by FOREIGN KEY (updated_by) REFERENCES identity.users(id) ON DELETE CASCADE
);

-- Create indexes for efficient querying
CREATE INDEX idx_password_reset_requests_user_id ON identity.password_reset_requests(user_id);
CREATE INDEX idx_password_reset_requests_initiated_by ON identity.password_reset_requests(initiated_by);
CREATE INDEX idx_password_reset_requests_created_at ON identity.password_reset_requests(created_at DESC);
CREATE INDEX idx_password_reset_requests_status ON identity.password_reset_requests(status);
CREATE INDEX idx_password_reset_requests_deleted_at ON identity.password_reset_requests(deleted_at);

-- Add comments for documentation
COMMENT ON TABLE identity.password_reset_requests IS 'Tracks admin-initiated password reset requests';
COMMENT ON COLUMN identity.password_reset_requests.user_id IS 'User whose password is being reset';
COMMENT ON COLUMN identity.password_reset_requests.initiated_by IS 'Admin/User Manager who triggered the reset';
COMMENT ON COLUMN identity.password_reset_requests.status IS 'Outcome of the reset request';
COMMENT ON COLUMN identity.password_reset_requests.created_by IS 'User who created this record';
COMMENT ON COLUMN identity.password_reset_requests.updated_by IS 'User who last updated this record';
COMMENT ON COLUMN identity.password_reset_requests.deleted_at IS 'Soft delete timestamp';
