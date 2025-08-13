-- Insert initial privacy policy
INSERT INTO "public_users"."policies" (
    type,
    version,
    language,
    title,
    content,
    last_updated_at
) VALUES 
    (
        'privacy',
        1,
        'en',
        'Privacy Policy',
        'This is our initial privacy policy content. We respect your privacy and are committed to protecting your personal data.',
        now()
    ),
    (
        'terms',
        1,
        'en',
        'Terms of Service',
        'These are the terms of service for using our application. By using our service, you agree to these terms.',
        now()
    ),
    (
        'cookie',
        1,
        'en',
        'Cookie Policy',
        'This cookie policy explains how we use cookies and similar technologies on our website.',
        now()
    )
ON CONFLICT (type, version, language) DO NOTHING;
