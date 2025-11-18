
WITH
-- Fetch the UUIDs of the Region Types we inserted earlier
region_type_ids AS (
    SELECT
        id,
        title
    FROM cad_core.jurisdiction_type
    WHERE title IN ('JURISDICTION', 'DISTRICT', 'COUNCIL_DISTRICT', 'FIRST_DUE')
),
-- Fetch the UUIDs of the Geometry Styles we inserted earlier
geometry_style_ids AS (
    SELECT
        id,
        name
    FROM cad_core.geometry_style
    WHERE name = 'Council District Area Style' -- Using the polygon style for all boundary regions
)

-- 2. Insert actual region data
INSERT INTO "cad_core"."jurisdictions" (
    "tenant_id",
    "created_by",
    "updated_by",
    "version",
    "status", 
    "jurisdiction_type",
    "value",
    "description",
    "geom",
    "geometry_style"
)
-- Region 1: Highest Level Jurisdiction (JURISDICTION)
SELECT
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID AS tenant_id,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID AS created_by,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID AS updated_by,
    1,
    TRUE,
    (SELECT id FROM region_type_ids WHERE title = 'JURISDICTION'),
    'West Coast Authority',
    'Overall administrative region for major western operations.',
    ST_GeomFromText('MultiPolygon(((0 0, 0 10, 10 10, 10 0, 0 0)))', 4326),
    (SELECT id FROM geometry_style_ids LIMIT 1) -- Use the fetched style ID
-- tenant/user UUIDs inlined above
UNION ALL

-- Region 2: A District within the Jurisdiction (DISTRICT)
SELECT
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    1,
    TRUE,
    (SELECT id FROM region_type_ids WHERE title = 'DISTRICT'),
    'Northern Sector District 101',
    'Main operational sector covering the north territory.',
    ST_GeomFromText('MultiPolygon(((1 1, 1 5, 5 5, 5 1, 1 1)))', 4326),
    (SELECT id FROM geometry_style_ids LIMIT 1)
-- tenant/user UUIDs inlined above
UNION ALL

-- Region 3: A Council District (COUNCIL_DISTRICT)
SELECT
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    1,
    TRUE,
    (SELECT id FROM region_type_ids WHERE title = 'COUNCIL_DISTRICT'),
    'CD 14 - Downtown Central',
    'Electoral district for central business area.',
    ST_GeomFromText('MultiPolygon(((2 2, 2 4, 4 4, 4 2, 2 2)))', 4326),
    (SELECT id FROM geometry_style_ids LIMIT 1)
-- tenant/user UUIDs inlined above
UNION ALL

-- Region 4: A First Due Area (FIRST_DUE)
SELECT
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID,
    1,
    TRUE,
    (SELECT id FROM region_type_ids WHERE title = 'FIRST_DUE'),
    'FD 1A - Fire Zone 5',
    'Primary response area for Fire Station 5.',
    ST_GeomFromText('MultiPolygon(((2.5 2.5, 2.5 3.5, 3.5 3.5, 3.5 2.5, 2.5 2.5)))', 4326),
    (SELECT id FROM geometry_style_ids LIMIT 1);