-- Seed incident_status for testing purposes

-- Insert incident statuses for first tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f)
INSERT INTO "core"."incident_status" (
    tenant_id,
    value,
    active,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Planned',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Monitoring',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Active',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Resolved',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Closed',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);

-- Insert incident statuses for second tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a)
INSERT INTO "core"."incident_status" (
    tenant_id,
    value,
    active,
    created_at,
    created_by,
    updated_at,
    updated_by
) VALUES
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Planned',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Monitoring',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Active',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Resolved',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a',
    'Closed',
    true,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);
