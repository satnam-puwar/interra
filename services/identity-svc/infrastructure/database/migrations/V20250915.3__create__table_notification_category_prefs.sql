-- Per-category override (nullable = inherit)
CREATE TABLE user_notification_category_prefs (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES notification_categories(id) ON DELETE CASCADE,
  email_override BOOLEAN,     -- NULL => inherit
  sms_override BOOLEAN,
  in_app_override BOOLEAN,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, category_id)
);
CREATE INDEX idx_user_cat_prefs_user ON user_notification_category_prefs(user_id);