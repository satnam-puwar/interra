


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
    'f9e1d8c7-b4a2-4c5f-9e6b-5d3a1e2c8f9b',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),(
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'e8f1c4a9-d7b3-4e6f-8c5d-9b1a4c3e7f8d',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),(
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'c8d4e1f9-a5b2-4c7e-9f3d-6b8a1c4e9d2f',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),(
    
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a4b7e2d9-c8f1-4a6e-9d3b-5c8f1a2e7d4c',
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'

) ON CONFLICT (user_id, role_id) DO NOTHING;