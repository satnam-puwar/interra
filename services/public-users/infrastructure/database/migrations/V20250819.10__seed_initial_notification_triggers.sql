-- Insert initial privacy policy
INSERT INTO "public_users"."notification_triggers" (
    name
) VALUES 
    -- name: string; // text [unique, not null, note: 'new_message, system_alert, etc']
    ( 'new_message' ),
    ( 'system_alert' ),
    ( 'account_update' );
