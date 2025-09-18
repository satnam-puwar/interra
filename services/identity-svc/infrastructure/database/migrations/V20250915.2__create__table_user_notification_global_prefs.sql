-- Global prefs (one row per user). Assume users table exists.
CREATE TABLE "identity"."user_notification_global_prefs" (
  user_id UUID PRIMARY KEY REFERENCES "identity"."users"(id) ON DELETE CASCADE,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sms_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified BOOLEAN NOT NULL DEFAULT TRUE, -- assume verified at registration
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL,                 -- actor
  updated_by UUID NOT NULL                  -- actor
);