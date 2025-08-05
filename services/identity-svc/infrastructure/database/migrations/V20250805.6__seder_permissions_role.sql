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

-- Create module-specific roles (each module has its own set of roles)
-- User Management Module Roles
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', 'User Admin', 'Full administrative access to user management', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', 'User Manager', 'Can create, update and view users', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('c5d1e8f2-a9b4-4c7d-9e3b-6a1f8e2c4d9a', 'User Viewer', 'Can only view user information', 'e1f4a9c8-d7b3-4f2a-8c5d-6b9e1a4c8d7b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Tenant Management Module Roles
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', 'Tenant Admin', 'Full administrative access to tenant management', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', 'Tenant Manager', 'Can create, update and view tenants', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b2f7c3e1-d9a5-4b6c-8f4d-7a3e9c1b5f2a', 'Tenant Viewer', 'Can only view tenant information', 'c5d8e1f4-a2b7-4c3e-9b6a-7d1f8e4c2b9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Role Management Module Roles
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f', 'Role Admin', 'Full administrative access to role management', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('f3a8d2c6-e1b9-4d5f-8c7a-9e4b2f6a8d1c', 'Role Manager', 'Can create, update and view roles', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d6c1f4e8-b3a9-4e2d-8f6c-5a7d9c2e4f1b', 'Role Viewer', 'Can only view role information', '8f1e4c7d-3b9a-4e6f-9c5d-2b8a1c9e4f7d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Module Management Module Roles
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c', 'Module Admin', 'Full administrative access to module management', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('e9f2c5a1-d4b8-4e7c-8a6f-3c5d8e1a9f2c', 'Module Manager', 'Can create, update and view modules', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b1c8f4e2-a7d9-4b5c-8e3f-6a9d2c4f8e1b', 'Module Viewer', 'Can only view module information', '4a2c9b1e-7f6d-4e3a-8c5b-9d1e4f8c7b3a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Assign permissions to User Management roles
-- User Admin role gets all user permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('d3c9b8e1-a6f2-4c5d-9a7b-8e1c2a5d9f3b', 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a9c2b8e1-d3f6-4a7b-8c5d-9e1f2a3c4b7e', 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c8a3e7b-4d9f-4e6c-8b5a-2f1d9e7c4f3b', 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('6f2d9c8b-1e7a-4c3f-8a5d-9e4c1b2a7f3d', 'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- User Manager role gets create, read, update permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('d3c9b8e1-a6f2-4c5d-9a7b-8e1c2a5d9f3b', 'd1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a9c2b8e1-d3f6-4a7b-8c5d-9e1f2a3c4b7e', 'd1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c8a3e7b-4d9f-4e6c-8b5a-2f1d9e7c4f3b', 'd1f8e4c2-b9a3-4d7f-8c6e-5a1b9e2d4f8b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- User Viewer role gets only read permission
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('a9c2b8e1-d3f6-4a7b-8c5d-9e1f2a3c4b7e', 'c5d1e8f2-a9b4-4c7d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Assign permissions to Tenant Management roles
-- Tenant Admin role gets all tenant permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('b3a7c1d9-e8f2-4c5d-8a6e-7b4c3d1e9a5f', 'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('4f1e7b2a-6d9c-4e3f-8a5b-9d1c7b8e4f3a', 'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('7d1f9e2c-4b5a-4e3d-8c6b-9a2c1d8e4f7a', 'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('c9e4b2a6-d7f1-4e8c-9b5a-1d3f7e2c9b4d', 'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Tenant Manager role gets create, read, update permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('b3a7c1d9-e8f2-4c5d-8a6e-7b4c3d1e9a5f', 'a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('4f1e7b2a-6d9c-4e3f-8a5b-9d1c7b8e4f3a', 'a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('7d1f9e2c-4b5a-4e3d-8c6b-9a2c1d8e4f7a', 'a1d9e2c8-f7b4-4c5d-9e3b-6a1f8e2c4d9a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Tenant Viewer role gets only read permission
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('4f1e7b2a-6d9c-4e3f-8a5b-9d1c7b8e4f3a', 'b2f7c3e1-d9a5-4b6c-8f4d-7a3e9c1b5f2a', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Assign permissions to Role Management roles
-- Role Admin role gets all role permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('e7b9f1d4-c3a2-4e8c-9b6d-5a1f2e8c7b3d', 'c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c9e4f8d-7b2a-4d6c-8e3f-5a1d9e2c4b7d', 'c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b9d4e7c1-f2a8-4c3d-8e6b-5d9a1f2e7c4f', 'c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('f2a8c1d9-e7b4-4e6c-9d5a-1b3f8e7c4a6d', 'c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Role Manager role gets create, read, update permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('e7b9f1d4-c3a2-4e8c-9b6d-5a1f2e8c7b3d', 'f3a8d2c6-e1b9-4d5f-8c7a-9e4b2f6a8d1c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('1c9e4f8d-7b2a-4d6c-8e3f-5a1d9e2c4b7d', 'f3a8d2c6-e1b9-4d5f-8c7a-9e4b2f6a8d1c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('b9d4e7c1-f2a8-4c3d-8e6b-5d9a1f2e7c4f', 'f3a8d2c6-e1b9-4d5f-8c7a-9e4b2f6a8d1c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Role Viewer role gets only read permission
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('1c9e4f8d-7b2a-4d6c-8e3f-5a1d9e2c4b7d', 'd6c1f4e8-b3a9-4e2d-8f6c-5a7d9c2e4f1b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Assign permissions to Module Management roles
-- Module Admin role gets all module permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('8c1d9e2c-4f7b-4a5d-8e6b-9c3a1f2e8d4c', 'a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d4e7b3a9-c1f8-4e5d-8c6b-9a2c1e8f7d4b', 'a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('5b1f9e2c-4a7d-4e8b-9c3f-8a2d1e7c4f6d', 'a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('a9e2f1b8-c4d7-4e6f-9a3b-1d7c5f8e4c9a', 'a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Module Manager role gets create, read, update permissions
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('8c1d9e2c-4f7b-4a5d-8e6b-9c3a1f2e8d4c', 'e9f2c5a1-d4b8-4e7c-8a6f-3c5d8e1a9f2c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('d4e7b3a9-c1f8-4e5d-8c6b-9a2c1e8f7d4b', 'e9f2c5a1-d4b8-4e7c-8a6f-3c5d8e1a9f2c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
    ('5b1f9e2c-4a7d-4e8b-9c3f-8a2d1e7c4f6d', 'e9f2c5a1-d4b8-4e7c-8a6f-3c5d8e1a9f2c', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;

-- Module Viewer role gets only read permission
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) VALUES
    ('d4e7b3a9-c1f8-4e5d-8c6b-9a2c1e8f7d4b', 'b1c8f4e2-a7d9-4b5c-8e3f-6a9d2c4f8e1b', TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (permission_id, role_id) DO NOTHING;