CREATE TYPE "identity"."user_two_factor_methods" AS ENUM ('email','sms','authenticator');

ALTER TABLE "identity"."users"
ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "identity"."users"
ADD COLUMN IF NOT EXISTS two_factor_method "identity"."user_two_factor_methods" NOT NULL DEFAULT 'email';