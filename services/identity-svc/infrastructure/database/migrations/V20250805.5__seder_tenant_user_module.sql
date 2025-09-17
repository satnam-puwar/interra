-- Create system tenant
INSERT INTO "identity"."tenants" (
    id,
    name,
    contact_email,
    contact_number,
    address,
    is_active,
    created_by,
    updated_by
) VALUES (
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'System Tenant',
    'system@company.com',
    '+1-000-000-0000',
    'System Address',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
) ON CONFLICT (name) DO NOTHING;

-- Create system admin user
INSERT INTO "identity"."users" (
    id,
    tenant_id,
    auth_id,
    first_name,
    middle_name,
    last_name,
    email,
    username,
    phone_number,
    is_active,
    created_by,
    updated_by
) VALUES (
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    '65e0b059-cb82-45b3-99be-013d908eec89',
    'System',
    NULL,
    'Administrator',
    'superadmin@gmail.com',
    'system_admin',
    '+1-000-000-0001',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
) ON CONFLICT (id) DO NOTHING;

-- Create core modules
INSERT INTO "identity"."modules" (
    id,
    name,
    description,
    is_active,
    created_by,
    updated_by
) VALUES
    ('e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', 'User Management', 'Core user administration and management module', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', 'Tenant Management', 'Tenant administration and configuration module', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', 'Role Management', 'Role and permission management module', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', 'Module Management', 'Module administration and configuration', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Assign modules to the default tenant
INSERT INTO "identity"."tenant_modules" (
    tenant_id,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (tenant_id, module_id) DO NOTHING;


