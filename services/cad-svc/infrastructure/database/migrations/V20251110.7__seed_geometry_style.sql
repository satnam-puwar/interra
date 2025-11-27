
WITH setup_variables AS (
    SELECT
        'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'::UUID AS TENANT_UUID,
        'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'::UUID AS USER_UUID
)
INSERT INTO cad_core.geometry_style (
    "tenant_id",
    "created_by",
    "updated_by",
    "version",
    "name",
    "description",
    "style_json"
)
SELECT
    sv.TENANT_UUID,
    sv.USER_UUID,
    sv.USER_UUID,
    1,
    'Fire Station Point Style',
    'Standard style for rendering fire station locations as points.',
    '{
        "type": "point",
        "color": "#FF0000",
        "size": 10,
        "icon": "fire-station",
        "label_field": "name"
    }'::JSONB
FROM setup_variables sv
UNION ALL
SELECT
    sv.TENANT_UUID,
    sv.USER_UUID,
    sv.USER_UUID,
    1,
    'Water Line Default Style',
    'Style for water lines indicating high pressure.',
    '{
        "type": "line",
        "stroke_color": "#00AEEF",
        "stroke_width": 3,
        "stroke_opacity": 0.8,
        "line_cap": "round"
    }'::JSONB
FROM setup_variables sv
UNION ALL
SELECT
    sv.TENANT_UUID,
    sv.USER_UUID,
    sv.USER_UUID,
    1,
    'Council District Area Style',
    'Style for rendering political or administrative boundaries.',
    '{
        "type": "polygon",
        "fill_color": "#FFD700",
        "fill_opacity": 0.3,
        "border_color": "#FFA500",
        "border_width": 2
    }'::JSONB
FROM setup_variables sv;