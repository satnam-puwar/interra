-- Roles assigned when invite is used
CREATE TABLE "identity"."invitation_roles" (
  invitation_link_id UUID NOT NULL REFERENCES "identity"."invitations"(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES "identity"."roles"(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (invitation_link_id, role_id)
);

CREATE OR REPLACE FUNCTION "identity".trigger_invitation_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_invitation_roles_updated_at
    BEFORE UPDATE ON "identity"."invitation_roles"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_invitation_roles_updated_at();