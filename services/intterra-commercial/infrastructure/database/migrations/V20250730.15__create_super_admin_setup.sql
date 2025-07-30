

INSERT INTO "user" (
    id,
    auth_id,
    first_name,
    middle_name,
    last_name,
    email,
    username,
    mfa_name,
    mfa_enable,
    is_system_application_user,
    is_active,
    created_by
) VALUES (
    '67ec2f55-d7ff-4e60-8a7a-f003ac403225',
    '67ec2f55-d7ff-4e60-8a7a-f003ac403224',
    'System',
    NULL,
    'Admin',
    'superadmin@gmail.com',
    'system_admin',
    NULL,
    FALSE,
    TRUE,
    TRUE,
    NULL
) ON CONFLICT (email, username) DO NOTHING;

-- Create core modules
INSERT INTO module (id, name, description, is_core_module, is_active) VALUES
    (uuid_generate_v4(), 'User Management', 'Core user administration and management module', TRUE, TRUE),
    (uuid_generate_v4(), 'Tenant Management', 'Tenant administration and configuration module', TRUE, TRUE),
    (uuid_generate_v4(), 'Role Management', 'Role and permission management module', TRUE, TRUE)
ON CONFLICT (name) DO NOTHING;

-- Create core permissions with module-wise keys (CRUD operations)
-- User Management Permissions
INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'user.create', 'User Creation', 'Allows creating new user accounts', m.id FROM module m WHERE m.name = 'User Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'user.create');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'user.read', 'User Read', 'Allows viewing user account details', m.id FROM module m WHERE m.name = 'User Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'user.read');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'user.update', 'User Update', 'Allows modifying existing user account details', m.id FROM module m WHERE m.name = 'User Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'user.update');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'user.delete', 'User Delete', 'Allows deleting user accounts', m.id FROM module m WHERE m.name = 'User Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'user.delete');

-- Tenant Management Permissions
INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'tenant.create', 'Tenant Creation', 'Allows creating new tenant organizations', m.id FROM module m WHERE m.name = 'Tenant Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'tenant.create');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'tenant.read', 'Tenant Read', 'Allows viewing tenant organization details', m.id FROM module m WHERE m.name = 'Tenant Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'tenant.read');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'tenant.update', 'Tenant Update', 'Allows modifying existing tenant organization details', m.id FROM module m WHERE m.name = 'Tenant Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'tenant.update');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'tenant.delete', 'Tenant Delete', 'Allows deleting tenant organizations', m.id FROM module m WHERE m.name = 'Tenant Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'tenant.delete');

-- Role Management Permissions
INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'role.create', 'Role Creation', 'Allows creating new roles', m.id FROM module m WHERE m.name = 'Role Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'role.create');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'role.read', 'Role Read', 'Allows viewing role details', m.id FROM module m WHERE m.name = 'Role Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'role.read');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'role.update', 'Role Update', 'Allows modifying existing role details', m.id FROM module m WHERE m.name = 'Role Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'role.update');

INSERT INTO permissions (id, permission_key, permission_name, description, module_id) 
SELECT uuid_generate_v4(), 'role.delete', 'Role Delete', 'Allows deleting roles', m.id FROM module m WHERE m.name = 'Role Management' AND NOT EXISTS (SELECT 1 FROM permissions WHERE permission_key = 'role.delete');

-- Remove existing roles and add new ones
DELETE FROM role WHERE role_name IN ('Super Administrator', 'Platform Administrator');

INSERT INTO role (
    id,
    role_name,
    description,
    is_system_application_role,
    is_default,
    is_custom,
    tenant_id
) VALUES 
    (uuid_generate_v4(), 'System Administrator', 'Ultimate platform access with all permissions and administrative capabilities', TRUE, FALSE, FALSE, NULL),
    (uuid_generate_v4(), 'Customer Administrator', 'Administrator role for managing customer-specific settings and users', FALSE, TRUE, FALSE, NULL),
    (uuid_generate_v4(), 'User Manager', 'Manages users within their assigned tenant', FALSE, TRUE, FALSE, NULL),
    (uuid_generate_v4(), 'Standard User', 'Standard user access with general application permissions', FALSE, TRUE, FALSE, NULL),
    (uuid_generate_v4(), 'Read-Only User', 'User with read-only access to application data', FALSE, TRUE, FALSE, NULL)
ON CONFLICT (role_name) DO NOTHING;

-- Assign all permissions to System Administrator role
-- First, delete existing mappings for the old Super Administrator role if any, to prevent conflicts
DELETE FROM role_permission_mapping rpm
USING role r
WHERE rpm.role_id = r.id AND r.role_name = 'Super Administrator';

INSERT INTO role_permission_mapping (id, role_id, permission_id, assign_by)
SELECT 
    uuid_generate_v4(),
    r.id,
    p.id,
    '67ec2f55-d7ff-4e60-8a7a-f003ac403225'
FROM role r
CROSS JOIN permissions p
WHERE r.role_name = 'System Administrator'
AND NOT EXISTS (
    SELECT 1 FROM role_permission_mapping rpm 
    WHERE rpm.role_id = r.id AND rpm.permission_id = p.id
);

INSERT INTO user_role_tenant_mapping (
    id,
    user_id,
    role_id,
    tenant_id,
    is_active,
    created_by,
    expire_at
)
SELECT 
    uuid_generate_v4(),
    '67ec2f55-d7ff-4e60-8a7a-f003ac403225',
    r.id,
    NULL,
    TRUE,
    '67ec2f55-d7ff-4e60-8a7a-f003ac403225',
    NULL
FROM role r
WHERE r.role_name = 'System Administrator'
AND NOT EXISTS (
    SELECT 1 FROM user_role_tenant_mapping urtm 
    WHERE urtm.user_id = '67ec2f55-d7ff-4e60-8a7a-f003ac403225' 
    AND urtm.role_id = r.id 
    AND urtm.tenant_id IS NULL
);