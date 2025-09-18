-- Per-category override (nullable = inherit)
CREATE TABLE "identity"."user_notification_category_prefs" (
  user_id UUID NOT NULL REFERENCES "identity"."users"(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES "identity"."notification_categories"(id) ON DELETE CASCADE,
  email_override BOOLEAN,     -- NULL => inherit
  sms_override BOOLEAN,
  in_app_override BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  creted_by UUID NOT NULL,                 -- actor
  updated_by UUID NOT NULL,                 -- actor
  PRIMARY KEY (user_id, category_id)
);
CREATE INDEX idx_user_cat_prefs_user ON "identity"."user_notification_category_prefs"(user_id);