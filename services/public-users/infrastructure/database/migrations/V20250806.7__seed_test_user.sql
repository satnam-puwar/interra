-- Insert test user for development/testing
INSERT INTO "public_users"."users" (
    id,
    provider_id,
    email,
    first_name,
    last_name,
    is_active,
) VALUES (
    '550e8400-e29b-41d4-a716-446655440000',
    'test-provider-123',
    'test@example.com',
    'Test',
    'User',
    true,
) ON CONFLICT (email) DO NOTHING;
