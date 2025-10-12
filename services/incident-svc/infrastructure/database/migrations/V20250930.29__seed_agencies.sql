-- Seed agencies for testing purposes

-- Insert agencies for first tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f)
INSERT INTO "core"."agencies" (
    tenant_id,
    name,
    description,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Fire Department District 1',
    'Primary fire response agency for District 1',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Emergency Medical Services',
    'EMS and ambulance services provider',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Police Department',
    'Law enforcement and public safety agency',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);

-- Insert agencies for second tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a)
INSERT INTO "core"."agencies" (
    tenant_id,
    name,
    description,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Forestry Service',
    'Wildland fire management and forestry agency',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'County Sheriff Office',
    'County-level law enforcement and emergency response',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Hazmat Response Team',
    'Specialized hazardous materials response unit',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);
