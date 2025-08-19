CREATE TABLE IF NOT EXISTS "public_users"."notification_triggers" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL
);
$$ LANGUAGE 'plpgsql';