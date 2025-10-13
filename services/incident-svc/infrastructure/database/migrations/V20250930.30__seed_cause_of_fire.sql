-- Seed cause of fire for testing purposes

-- Insert cause of fire for first tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f)
INSERT INTO "core"."cause_of_fire" (
    tenant_id,
    value,
    description,
    active,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Lightning',
    'Fire caused by natural lightning strike',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Human Activity',
    'Fire caused by human negligence or activity',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Equipment Malfunction',
    'Fire caused by equipment failure or malfunction',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);

-- Insert cause of fire for second tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a)
INSERT INTO "core"."cause_of_fire" (
    tenant_id,
    value,
    description,
    active,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Arson',
    'Deliberately set fire',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Electrical',
    'Fire caused by electrical system failure',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Unknown',
    'Fire with undetermined or unknown cause',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);
