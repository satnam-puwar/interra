-- Insert test user for development/testing
INSERT INTO "public_users"."users" (
    id,
    provider_id,
    email,
    first_name,
    last_name,
    is_active,
    created_by,
    updated_by
) VALUES (
    '550e8400-e29b-41d4-a716-446655440000',
    'test-provider-123',
    'test@example.com',
    'Test',
    'User',
    true,
    '550e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440001'
) ON CONFLICT (email) DO NOTHING;
