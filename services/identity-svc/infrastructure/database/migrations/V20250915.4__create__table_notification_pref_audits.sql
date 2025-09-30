CREATE TABLE "identity"."notification_pref_audits" (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES "identity"."users"(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('GLOBAL','CATEGORY')),
  category_id UUID REFERENCES "identity"."notification_categories"(id) ON DELETE CASCADE,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by UUID NOT NULL,                 -- actor
  old_values JSONB,
  new_values JSONB
);

CREATE INDEX idx_pref_audits_user ON "identity"."notification_pref_audits"(user_id);