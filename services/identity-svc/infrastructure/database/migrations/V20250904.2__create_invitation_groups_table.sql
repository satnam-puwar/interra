-- Groups assigned when invite is used
CREATE TABLE "identity"."invitation_groups" (
  invitation_link_id UUID NOT NULL REFERENCES "identity"."invitations"(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES "identity"."groups"(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (invitation_link_id, group_id)
);

CREATE OR REPLACE FUNCTION "identity".trigger_invitation_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_invitation_groups_updated_at
    BEFORE UPDATE ON "identity"."invitation_groups"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_invitation_groups_updated_at();
