
WITH setup_variables AS (
    SELECT
        'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID AS TENANT_UUID,
        'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID AS USER_UUID
),

-- 1. Insert Level 1: JURISDICTION (Parent is NULL)
L1 AS (
    INSERT INTO cad_core.jurisdiction_type (tenant_id, title, description, created_by, updated_by)
    SELECT
        sv.TENANT_UUID,
        'JURISDICTION',
        'Top-level territorial or legal authority (e.g., Federal or State)',
        sv.USER_UUID,
        sv.USER_UUID
    FROM setup_variables sv
    RETURNING id
),

-- 2. Insert Level 2: DISTRICT (Parent is JURISDICTION)
L2 AS (
    INSERT INTO cad_core.jurisdiction_type (tenant_id, title, description, jurisdiction_type_parent, created_by, updated_by)
    SELECT
        sv.TENANT_UUID,
        'DISTRICT',
        'Major administrative subdivision, subordinate to JURISDICTION (e.g., Judicial or Major Service Area)',
        l1.id,
        sv.USER_UUID,
        sv.USER_UUID
    FROM setup_variables sv, L1 l1
    RETURNING id
),

-- 3. Insert Level 3: COUNCIL_DISTRICT (Parent is DISTRICT)
L3 AS (
    INSERT INTO cad_core.jurisdiction_type (tenant_id, title, description, jurisdiction_type_parent, created_by, updated_by)
    SELECT
        sv.TENANT_UUID,
        'COUNCIL_DISTRICT',
        'Localized political boundary for electing representatives (e.g., City Council Ward)',
        l2.id,
        sv.USER_UUID,
        sv.USER_UUID
    FROM setup_variables sv, L2 l2
    RETURNING id
)

-- 4. Insert Level 4: FIRST_DUE (Parent is COUNCIL_DISTRICT)
INSERT INTO cad_core.jurisdiction_type (tenant_id, title, description, jurisdiction_type_parent, created_by, updated_by)
SELECT
    sv.TENANT_UUID,
    'FIRST_DUE',
    'Smallest operational zone, typically for initial emergency response assignment',
    l3.id,
    sv.USER_UUID,
    sv.USER_UUID
FROM setup_variables sv, L3 l3
RETURNING id;