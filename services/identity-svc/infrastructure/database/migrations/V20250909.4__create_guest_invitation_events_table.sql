
CREATE TABLE "identity"."guest_invitation_events" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_invitation_id UUID NOT NULL REFERENCES "identity"."guest_invitations"(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,                -- e.g., 'CREATED', 'ACCEPTED', 'REVOKED', 'EXPIRED'
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id UUID,                           -- user responsible (NULL for system events like expiry)
  metadata JSONB,                           -- flexible payload (reason, ip, userAgent, etc.)
  created_by UUID NOT NULL,
  updated_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Helpful indexes for querying the event log
CREATE INDEX idx_guest_invitation_events_guest_invitation ON "identity"."guest_invitation_events"(guest_invitation_id);
CREATE INDEX idx_guest_invitation_events_event_type ON "identity"."guest_invitation_events"(event_type);

CREATE OR REPLACE FUNCTION "identity".trigger_guest_invitation_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_guest_invitation_events_updated_at
    BEFORE UPDATE ON "identity"."guest_invitation_events"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_guest_invitation_events_updated_at();
