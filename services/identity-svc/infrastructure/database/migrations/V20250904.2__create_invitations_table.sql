CREATE TABLE "identity"."invitations" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,                 -- tenant (agency) issuing invite
  purpose TEXT,                                            -- optional human-friendly label
  token TEXT NOT NULL UNIQUE,                              -- opaque random string (shown in URL)
  target_audience "identity"."invitation_target_audience" NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,                                  -- set when revoked
  revoked_by UUID,                                        -- user who revoked
  last_used_at TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  CHECK (expires_at > created_at)
);

-- Helpful indexes
CREATE INDEX idx_invitation_tenant ON "identity"."invitations"(tenant_id);
CREATE INDEX idx_invitation_expires_at ON "identity"."invitations"(expires_at);

-- Active (not revoked) - Note: expires_at check is done at query time since NOW() is not immutable
CREATE INDEX idx_invitation_active ON "identity"."invitations"(token)
  WHERE revoked_at IS NULL;


CREATE OR REPLACE FUNCTION "identity".trigger_invitations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_invitations_updated_at
    BEFORE UPDATE ON "identity"."invitations"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_invitations_updated_at();