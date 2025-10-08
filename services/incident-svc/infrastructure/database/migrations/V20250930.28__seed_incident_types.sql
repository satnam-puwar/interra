-- Seed incident types for testing purposes

-- Insert incident types for first tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f)
INSERT INTO "core"."incident_type" (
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
    'Wildfire',
    'Uncontrolled fire in wildland areas',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Structure Fire',
    'Fire in residential or commercial buildings',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
    'Medical Emergency',
    'Emergency medical services incident',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);

-- Insert incident types for second tenant (b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4g)
INSERT INTO "core"."incident_type" (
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
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4g',
    'Vehicle Accident',
    'Traffic collision or vehicle accident',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4g',
    'Hazardous Materials',
    'Hazmat incident requiring specialized response',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
),
(
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4g',
    'Natural Disaster',
    'Earthquake, flood, hurricane, or other natural disaster',
    TRUE,
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
    '2025-08-19 11:10:27.137411+05:30',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'
);
