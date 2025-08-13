CREATE TABLE IF NOT EXISTS "public_users"."otps" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- OTP details
    email TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    
    -- Status and expiry
    is_used BOOLEAN DEFAULT false,
    expires_at TIMESTAMPTZ NOT NULL,
    
    -- Audit fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for performance
CREATE INDEX idx_otps_email ON "public_users"."otps"(email);
CREATE INDEX idx_otps_email_code ON "public_users"."otps"(email, otp_code);
CREATE INDEX idx_otps_expires_at ON "public_users"."otps"(expires_at);
CREATE INDEX idx_otps_is_used ON "public_users"."otps"(is_used);

CREATE OR REPLACE FUNCTION "public_users".trigger_otps_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_otps_updated_at
    BEFORE UPDATE ON "public_users"."otps"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_otps_updated_at();
