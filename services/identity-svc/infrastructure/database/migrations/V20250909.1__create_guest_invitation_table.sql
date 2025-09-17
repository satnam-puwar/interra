CREATE TABLE "identity"."guest_invitations" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,                 -- inviting tenant
  email TEXT NOT NULL,                                        -- invitee email (use citext extension for case-insensitive)
  token TEXT NOT NULL UNIQUE,                                   -- single-use opaque token
  link_expires_at TIMESTAMPTZ NOT NULL,                         -- invitation link expiry
  account_expires_at TIMESTAMPTZ NOT NULL,                      -- guest account lifetime end
  purpose TEXT,                                                 -- optional label / context
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NOT NULL,                                     -- user manager authId
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID NOT NULL,                                     -- user manager authId
  accepted_at TIMESTAMPTZ,                                      -- when guest completed setup
  accepted_user_id UUID,                                        -- newly created guest user authId
  revoked_at TIMESTAMPTZ,
  revoked_by UUID,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,                    -- Derived status; keep a materialized column if needed for indexing performance
  CHECK (link_expires_at <= account_expires_at),
  CHECK (
    (accepted_at IS NULL AND accepted_user_id IS NULL)
    OR (accepted_at IS NOT NULL AND accepted_user_id IS NOT NULL)
  )
);


CREATE INDEX idx_guest_invitation_tenant ON "identity"."guest_invitations"(tenant_id);
CREATE INDEX idx_guest_invitation_email ON "identity"."guest_invitations"(email);
CREATE INDEX idx_guest_invitation_link_expires_at ON "identity"."guest_invitations"(link_expires_at);
CREATE INDEX idx_guest_invitation_account_expires_at ON "identity"."guest_invitations"(account_expires_at);

CREATE INDEX idx_guest_invitation_active ON "identity"."guest_invitations"(token)
  WHERE revoked_at IS NULL;

CREATE OR REPLACE FUNCTION "identity".trigger_guest_invitations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_guest_invitations_updated_at
    BEFORE UPDATE ON "identity"."guest_invitations"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_guest_invitations_updated_at();