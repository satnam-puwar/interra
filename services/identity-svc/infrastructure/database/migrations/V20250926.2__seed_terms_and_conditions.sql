-- Seed default Terms and Conditions for the system tenant
INSERT INTO "identity"."terms_and_conditions" (
    id,
    tenant_id,
    version,
    effective_at,
    is_active,
    is_deleted,
    created_by,
    updated_by
) VALUES (
    'c1d8e5a2-4b7f-4a8c-9e3d-2f5b8a1c6e9d',
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', -- System tenant ID
    '1.0.0',
    '2025-09-26 00:00:00+00',
    TRUE,
    FALSE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', -- System admin user ID
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'  -- System admin user ID
) ON CONFLICT (id) DO NOTHING;

-- Seed default Terms and Conditions translations
INSERT INTO "identity"."terms_and_conditions_translations" (
    id,
    terms_and_conditions_id,
    locale,
    title,
    body_html,
    created_by,
    updated_by
) VALUES (
    'f2a9b8c3-6d4e-4f1a-8b5c-1e7d9a3f6b2c',
    'c1d8e5a2-4b7f-4a8c-9e3d-2f5b8a1c6e9d',
    'en',
    'Terms and Conditions of Service',
    '<h1>Terms and Conditions</h1>
    <h2>1. Acceptance of Terms</h2>
    <p>By accessing and using this service, you accept and agree to be bound by the terms and provision of this agreement.</p>
    
    <h2>2. Use License</h2>
    <p>Permission is granted to temporarily access and use this service for personal, non-commercial transitory viewing only.</p>
    
    <h2>3. Disclaimer</h2>
    <p>The materials on this service are provided on an ''as is'' basis. The company makes no warranties, expressed or implied.</p>
    
    <h2>4. Limitations</h2>
    <p>In no event shall the company or its suppliers be liable for any damages arising out of the use or inability to use this service.</p>
    
    <h2>5. Privacy Policy</h2>
    <p>Your privacy is important to us. Please review our Privacy Policy, which also governs your use of the service.</p>
    
    <h2>6. Modifications</h2>
    <p>The company may revise these terms of service at any time without notice. By using this service, you are agreeing to be bound by the then current version of these terms of service.</p>
    
    <p><em>Last updated: September 26, 2025</em></p>',
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d', -- System admin user ID
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'  -- System admin user ID
) ON CONFLICT (terms_and_conditions_id, locale) DO NOTHING;

-- Enable Terms and Conditions for the system tenant
INSERT INTO "identity"."tenant_tnc_settings" (
    id,
    tenant_id,
    is_enabled,
    last_updated_by
) VALUES (
    'd3b7c4f8-5e2a-4c9b-8f1d-6a9e2b5c8f7a',
    'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f', -- System tenant ID
    TRUE,
    'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'  -- System admin user ID
) ON CONFLICT (tenant_id) DO NOTHING;