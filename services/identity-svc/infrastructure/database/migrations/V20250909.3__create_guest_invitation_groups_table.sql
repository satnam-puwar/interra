CREATE TABLE "identity"."guest_invitation_groups" (
  guest_invitation_id UUID NOT NULL REFERENCES "identity"."guest_invitations"(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES "identity"."groups"(id),
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guest_invitation_id, group_id)
);

-- Index for roles to speed up lookups by group
CREATE INDEX idx_guest_invitation_groups_group ON "identity"."guest_invitation_groups"(group_id);


CREATE OR REPLACE FUNCTION "identity".trigger_guest_invitation_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_guest_invitation_groups_updated_at
    BEFORE UPDATE ON "identity"."guest_invitation_groups"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_guest_invitation_groups_updated_at();