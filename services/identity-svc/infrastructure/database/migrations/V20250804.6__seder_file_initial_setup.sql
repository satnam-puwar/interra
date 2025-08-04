-- Create system tenant
INSERT INTO "identity"."tenants" (
    id,
    name,
    contact_email,
    contact_number,
    address,
    is_active,
    created_by
) VALUES (
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'System Tenant',
    'system@company.com',
    '+1-000-000-0000',
    'System Address',
    TRUE,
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
    created_by
) VALUES (
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    '67ec2f55-d7ff-4e60-8a7a-f003ac403224',
    'System',
    NULL,
    'Administrator',
    'superadmin@gmail.com',
    'system_admin',
    '+1-000-000-0001',
    TRUE,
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

-- Create core permissions with module-wise keys (CRUD operations)
-- User Management Permissions
INSERT INTO "identity"."permissions" (
    id,
    key,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('d3c9b8e1-a6f2-4c5d-9a7b-8e1c2a5d9f3b', 'user.create', 'User Creation', 'Allows creating new user accounts', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a9c2b8e1-d3f6-4a7b-8c5d-9e1f2a3c4b7e', 'user.read', 'User Read', 'Allows viewing user account details', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c8a3e7b-4d9f-4e6c-8b5a-2f1d9e7c4f3b', 'user.update', 'User Update', 'Allows modifying existing user account details', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('6f2d9c8b-1e7a-4c3f-8a5d-9e4c1b2a7f3d', 'user.delete', 'User Delete', 'Allows deleting user accounts', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Tenant Management Permissions
INSERT INTO "identity"."permissions" (
    id,
    key,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('b3a7c1d9-e8f2-4c5d-8a6e-7b4c3d1e9a5f', 'tenant.create', 'Tenant Creation', 'Allows creating new tenant organizations', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('4f1e7b2a-6d9c-4e3f-8a5b-9d1c7b8e4f3a', 'tenant.read', 'Tenant Read', 'Allows viewing tenant organization details', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('7d1f9e2c-4b5a-4e3d-8c6b-9a2c1d8e4f7a', 'tenant.update', 'Tenant Update', 'Allows modifying existing tenant organization details', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('c9e4b2a6-d7f1-4e8c-9b5a-1d3f7e2c9b4d', 'tenant.delete', 'Tenant Delete', 'Allows deleting tenant organizations', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Role Management Permissions
INSERT INTO "identity"."permissions" (
    id,
    key,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('e7b9f1d4-c3a2-4e8c-9b6d-5a1f2e8c7b3d', 'role.create', 'Role Creation', 'Allows creating new roles', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c9e4f8d-7b2a-4d6c-8e3f-5a1d9e2c4b7d', 'role.read', 'Role Read', 'Allows viewing role details', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b9d4e7c1-f2a8-4c3d-8e6b-5d9a1f2e7c4f', 'role.update', 'Role Update', 'Allows modifying existing role details', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('f2a8c1d9-e7b4-4e6c-9d5a-1b3f8e7c4a6d', 'role.delete', 'Role Delete', 'Allows deleting roles', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Module Management Permissions
INSERT INTO "identity"."permissions" (
    id,
    key,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('8c1d9e2c-4f7b-4a5d-8e6b-9c3a1f2e8d4c', 'module.create', 'Module Creation', 'Allows creating new modules', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d4e7b3a9-c1f8-4e5d-8c6b-9a2c1e8f7d4b', 'module.read', 'Module Read', 'Allows viewing module details', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('5b1f9e2c-4a7d-4e8b-9c3f-8a2d1e7c4f6d', 'module.update', 'Module Update', 'Allows modifying existing module details', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a9e2f1b8-c4d7-4e6f-9a3b-1d7c5f8e4c9a', 'module.delete', 'Module Deletion', 'Allows deleting existing modules', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Create core roles
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    is_system_role,
    is_default_role,
    is_custom_role,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', 'System Administrator', 'Ultimate platform access with all permissions and administrative capabilities', TRUE, FALSE, FALSE, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', 'Tenant Administrator', 'Administrator role for managing tenant-specific settings and users', FALSE, TRUE, FALSE, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('c5d1e8f2-a9b4-4c7d-9e3b-6a1f8e2c4d9a', 'User Manager', 'Manages users within their assigned tenant', FALSE, TRUE, FALSE, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', 'Standard User', 'Standard user access with general application permissions', FALSE, TRUE, FALSE, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', 'Read-Only User', 'User with read-only access to application data', FALSE, TRUE, FALSE, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Assign roles to the default tenant
INSERT INTO "identity"."tenant_roles" (
    tenant_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'd1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'c5d1e8f2-a9b4-4c7d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', 'a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (tenant_id, role_id) DO NOTHING;

-- Assign all permissions to System Administrator role
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) 
SELECT 
    p.id,
    'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
FROM "identity"."permissions" p
WHERE NOT EXISTS (
    SELECT 1 FROM "identity"."role_permissions" rp 
    WHERE rp.role_id = 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b' 
    AND rp.permission_id = p.id
);

-- Assign system administrator role to the system admin user
INSERT INTO "identity"."user_roles" (
    user_id,
    role_id,
    is_active,
    created_by,
    updated_by
)
VALUES (
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
) ON CONFLICT (user_id, role_id) DO NOTHING;
