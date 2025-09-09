-- Usage audit log
CREATE TABLE "identity"."invitation_usages" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_link_id UUID NOT NULL REFERENCES "identity"."invitations"(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,                       -- the user (authId) who consumed the invite
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);