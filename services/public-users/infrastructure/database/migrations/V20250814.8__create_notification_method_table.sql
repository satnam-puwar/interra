CREATE TABLE IF NOT EXISTS "public_users"."notification_methods" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL
);
$$ LANGUAGE 'plpgsql';