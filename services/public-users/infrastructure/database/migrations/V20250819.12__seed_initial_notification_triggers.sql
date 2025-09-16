-- Insert initial notification triggers
INSERT INTO "public_users"."notification_triggers" (
    name
) VALUES   -- name: string; // text [unique, not null, note: 'user_action, system_alert, etc']
    ( 'user_action' ),
    ( 'system_alert' ),
    ( 'account_update' );
