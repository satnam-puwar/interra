
ALTER TABLE "identity"."users"
ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

DROP INDEX IF EXISTS "identity".idx_users_email;

DROP INDEX IF EXISTS "identity".idx_users_username;


CREATE UNIQUE INDEX idx_users_email
ON "identity"."users" (LOWER(email))
WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX idx_users_username
ON "identity"."users" (LOWER(username))
WHERE is_deleted = FALSE;