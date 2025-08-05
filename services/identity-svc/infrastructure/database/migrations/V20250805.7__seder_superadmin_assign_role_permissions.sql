
-- Create a Super Admin role that has all permissions across all modules (for system admin user)
INSERT INTO "identity"."roles" (
    id,
    name,
    description,
    module_id,
    is_active,
    created_by,
    updated_by
) VALUES 
    ('99999999-9999-4999-9999-999999999999', 'Super Administrator', 'System-wide administrator with all permissions across all modules', NULL, TRUE, 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d')
ON CONFLICT (id) DO NOTHING;

-- Assign all permissions to Super Administrator role
INSERT INTO "identity"."role_permissions" (
    permission_id,
    role_id,
    is_active,
    created_by,
    updated_by
) 
SELECT 
    p.id,
    '99999999-9999-4999-9999-999999999999',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
FROM "identity"."permissions" p
WHERE NOT EXISTS (
    SELECT 1 FROM "identity"."role_permissions" rp 
    WHERE rp.role_id = '99999999-9999-4999-9999-999999999999' 
    AND rp.permission_id = p.id
);

-- Assign super administrator role to the system admin user
INSERT INTO "identity"."user_roles" (
    user_id,
    role_id,
    is_active,
    created_by,
    updated_by
)
VALUES (
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '99999999-9999-4999-9999-999999999999',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
) ON CONFLICT (user_id, role_id) DO NOTHING;