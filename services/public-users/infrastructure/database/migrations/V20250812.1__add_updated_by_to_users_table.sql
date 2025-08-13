-- Migration: Add updated_by to users table
ALTER TABLE public_users.users ADD COLUMN updated_by UUID;
-- Optionally, set updated_by to created_by for existing rows
UPDATE public_users.users SET updated_by = created_by WHERE updated_by IS NULL;
-- Make updated_by NOT NULL
ALTER TABLE public_users.users ALTER COLUMN updated_by SET NOT NULL;
