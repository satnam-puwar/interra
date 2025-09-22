CREATE TABLE "identity"."guest_invitation_roles" (
  guest_invitation_id UUID NOT NULL REFERENCES "identity"."guest_invitations"(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES "identity"."roles"(id),
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guest_invitation_id, role_id)
);

CREATE INDEX idx_guest_invitation_roles_role ON "identity"."guest_invitation_roles"(role_id);


CREATE OR REPLACE FUNCTION "identity".trigger_guest_invitation_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_guest_invitation_roles_updated_at
    BEFORE UPDATE ON "identity"."guest_invitation_roles"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_guest_invitation_roles_updated_at();
