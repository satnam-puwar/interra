ALTER TABLE "identity"."guest_invitations"
ADD COLUMN IF NOT EXISTS email_verification_token TEXT;