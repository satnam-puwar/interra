CREATE TYPE "identity"."notification_severity" AS ENUM ('HIGH','MEDIUM','LOW');

CREATE TABLE "identity"."notification_categories" (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,              -- e.g. SYSTEM_ALERTS
  name TEXT NOT NULL,
  severity "identity"."notification_severity" NOT NULL,
  description TEXT,
  default_email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  default_sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_cat_active ON "identity"."notification_categories"(is_active);
CREATE INDEX idx_notif_cat_sort ON "identity"."notification_categories"(sort_order);
