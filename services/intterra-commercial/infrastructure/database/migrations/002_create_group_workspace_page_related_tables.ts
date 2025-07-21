import type { Kysely} from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Create user_group table
  await db.schema
    .createTable('user_group')
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('group_id', 'uuid', (col) => col.notNull())
    .addColumn('joined_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('added_by', 'uuid', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add primary key and constraints for user_group
  await sql`ALTER TABLE user_group ADD PRIMARY KEY (user_id, group_id)`.execute(db);

  await sql`
    ALTER TABLE user_group 
    ADD CONSTRAINT fk_user_group_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_group 
    ADD CONSTRAINT fk_user_group_group 
    FOREIGN KEY (group_id) REFERENCES "group"(group_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_group 
    ADD CONSTRAINT fk_user_group_added_by 
    FOREIGN KEY (added_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_user_group_updated_at 
    BEFORE UPDATE ON user_group 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create cross_tenant_group_member table
  await db.schema
    .createTable('cross_tenant_group_member')
    .addColumn('membership_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('group_id', 'uuid', (col) => col.notNull())
    .addColumn('user_source_tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('group_owner_tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('membership_status', sql`membership_status_enum`, (col) => col.notNull().defaultTo('PENDING_APPROVAL'))
    .addColumn('joined_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('added_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('member_context', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for cross_tenant_group_member
  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT fk_cross_tenant_member_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT fk_cross_tenant_member_group 
    FOREIGN KEY (group_id) REFERENCES "group"(group_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT fk_cross_tenant_member_source_tenant 
    FOREIGN KEY (user_source_tenant_id) REFERENCES tenant(tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT fk_cross_tenant_member_owner_tenant 
    FOREIGN KEY (group_owner_tenant_id) REFERENCES tenant(tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT fk_cross_tenant_member_added_by 
    FOREIGN KEY (added_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT unique_user_per_cross_tenant_group 
    UNIQUE (user_id, group_id)
  `.execute(db);

  await sql`
    ALTER TABLE cross_tenant_group_member 
    ADD CONSTRAINT check_expires_at_future_cross_tenant 
    CHECK (expires_at IS NULL OR expires_at > joined_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_cross_tenant_group_member_updated_at 
    BEFORE UPDATE ON cross_tenant_group_member 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create group_role table
  await db.schema
    .createTable('group_role')
    .addColumn('group_id', 'uuid', (col) => col.notNull())
    .addColumn('role_id', 'uuid', (col) => col.notNull())
    .addColumn('assigned_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('assigned_by', 'uuid', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add primary key and constraints for group_role
  await sql`ALTER TABLE group_role ADD PRIMARY KEY (group_id, role_id)`.execute(db);

  await sql`
    ALTER TABLE group_role 
    ADD CONSTRAINT fk_group_role_group 
    FOREIGN KEY (group_id) REFERENCES "group"(group_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE group_role 
    ADD CONSTRAINT fk_group_role_role 
    FOREIGN KEY (role_id) REFERENCES role(role_id)
  `.execute(db);

  await sql`
    ALTER TABLE group_role 
    ADD CONSTRAINT fk_group_role_assigned_by 
    FOREIGN KEY (assigned_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_group_role_updated_at 
    BEFORE UPDATE ON group_role 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create group_data_access_role table
  await db.schema
    .createTable('group_data_access_role')
    .addColumn('access_role_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('group_id', 'uuid', (col) => col.notNull())
    .addColumn('role_name', 'varchar(100)', (col) => col.notNull())
    .addColumn('permissions', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('access_scope', 'varchar(50)', (col) => col.notNull().defaultTo('LIMITED_ACCESS'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  // Add constraints for group_data_access_role
  await sql`
    ALTER TABLE group_data_access_role 
    ADD CONSTRAINT fk_group_data_access_role_group 
    FOREIGN KEY (group_id) REFERENCES "group"(group_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE group_data_access_role 
    ADD CONSTRAINT fk_group_data_access_role_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE group_data_access_role 
    ADD CONSTRAINT unique_role_name_per_group 
    UNIQUE (group_id, role_name)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_group_data_access_role_updated_at 
    BEFORE UPDATE ON group_data_access_role 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create workspace_user_access table
  await db.schema
    .createTable('workspace_user_access')
    .addColumn('access_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('access_type', sql`workspace_access_type_enum`, (col) => col.notNull().defaultTo('OBSERVER'))
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('granted_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('access_context', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for workspace_user_access
  await sql`
    ALTER TABLE workspace_user_access 
    ADD CONSTRAINT fk_workspace_access_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_access 
    ADD CONSTRAINT fk_workspace_access_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_access 
    ADD CONSTRAINT fk_workspace_access_granted_by 
    FOREIGN KEY (granted_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_access 
    ADD CONSTRAINT unique_user_workspace_access 
    UNIQUE (workspace_id, user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_access 
    ADD CONSTRAINT check_access_expires_future 
    CHECK (expires_at IS NULL OR expires_at > granted_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_workspace_user_access_updated_at 
    BEFORE UPDATE ON workspace_user_access 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create page_user_access table
  await db.schema
    .createTable('page_user_access')
    .addColumn('access_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('page_id', 'uuid', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('access_level', sql`page_access_level_enum`, (col) => col.notNull().defaultTo('VIEW_ONLY'))
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('granted_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('access_restrictions', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for page_user_access
  await sql`
    ALTER TABLE page_user_access 
    ADD CONSTRAINT fk_page_access_page 
    FOREIGN KEY (page_id) REFERENCES page(page_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE page_user_access 
    ADD CONSTRAINT fk_page_access_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE page_user_access 
    ADD CONSTRAINT fk_page_access_granted_by 
    FOREIGN KEY (granted_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE page_user_access 
    ADD CONSTRAINT unique_user_page_access 
    UNIQUE (page_id, user_id)
  `.execute(db);

  await sql`
    ALTER TABLE page_user_access 
    ADD CONSTRAINT check_page_access_expires_future 
    CHECK (expires_at IS NULL OR expires_at > granted_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_page_user_access_updated_at 
    BEFORE UPDATE ON page_user_access 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create workspace_role table
  await db.schema
    .createTable('workspace_role')
    .addColumn('role_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('role_name', 'varchar(100)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('permissions', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('scope', 'varchar(50)', (col) => col.notNull().defaultTo('WORKSPACE_SPECIFIC'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  // Add constraints for workspace_role
  await sql`
    ALTER TABLE workspace_role 
    ADD CONSTRAINT fk_workspace_role_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_role 
    ADD CONSTRAINT fk_workspace_role_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_role 
    ADD CONSTRAINT unique_workspace_role_name 
    UNIQUE (workspace_id, role_name)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_role 
    ADD CONSTRAINT check_workspace_role_name_length 
    CHECK (LENGTH(role_name) >= 2)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_workspace_role_updated_at 
    BEFORE UPDATE ON workspace_role 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create workspace_user_role table
  await db.schema
    .createTable('workspace_user_role')
    .addColumn('assignment_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('role_id', 'uuid', (col) => col.notNull())
    .addColumn('assigned_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('assigned_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('assignment_context', sql`assignment_context_enum`, (col) => col.notNull().defaultTo('PRIMARY_TENANT'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for workspace_user_role
  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT fk_workspace_user_role_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT fk_workspace_user_role_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT fk_workspace_user_role_role 
    FOREIGN KEY (role_id) REFERENCES workspace_role(role_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT fk_workspace_user_role_assigned_by 
    FOREIGN KEY (assigned_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT unique_workspace_user_role 
    UNIQUE (workspace_id, user_id, role_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_user_role 
    ADD CONSTRAINT check_workspace_role_expires_future 
    CHECK (expires_at IS NULL OR expires_at > assigned_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_workspace_user_role_updated_at 
    BEFORE UPDATE ON workspace_user_role 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create temporary_user table
  await db.schema
    .createTable('temporary_user')
    .addColumn('temp_user_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('first_name', 'varchar(100)', (col) => col.notNull())
    .addColumn('last_name', 'varchar(100)', (col) => col.notNull())
    .addColumn('temp_username', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('temp_password_hash', 'varchar(255)', (col) => col.notNull())
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('access_restrictions', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for temporary_user
  await sql`
    ALTER TABLE temporary_user 
    ADD CONSTRAINT fk_temporary_user_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE temporary_user 
    ADD CONSTRAINT fk_temporary_user_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE temporary_user 
    ADD CONSTRAINT check_temp_user_expires_future 
    CHECK (expires_at > created_at)
  `.execute(db);

  await sql`
    ALTER TABLE temporary_user 
    ADD CONSTRAINT check_temp_email_format 
    CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}')
  `.execute(db);


  // Create invitation_link table
  await db.schema
    .createTable('invitation_link')
    .addColumn('invitation_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('invitation_code', 'varchar(50)', (col) => col.notNull().unique())
    .addColumn('purpose', 'varchar(255)')
    .addColumn('target_audience', 'varchar(100)')
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('role_assignments', 'text')
    .addColumn('group_assignments', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.defaultTo(true))
    .addColumn('invitation_type', sql`invitation_type_enum`, (col) => col.defaultTo('SINGLE_USE'))
    .execute();

  // Add constraints for invitation_link
  await sql`
    ALTER TABLE invitation_link 
    ADD CONSTRAINT fk_invitation_link_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE invitation_link 
    ADD CONSTRAINT fk_invitation_link_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE invitation_link 
    ADD CONSTRAINT check_invitation_expires_future 
    CHECK (expires_at > created_at)
  `.execute(db);

  await sql`
    ALTER TABLE invitation_link 
    ADD CONSTRAINT check_invitation_code_format 
    CHECK (invitation_code ~* '^[a-zA-Z0-9_-]{10,50}')
  `.execute(db);

  // Create guest_invitation table
  await db.schema
    .createTable('guest_invitation')
    .addColumn('invitation_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('invitation_code', 'varchar(50)', (col) => col.notNull().unique())
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('role_assignments', 'text')
    .addColumn('group_assignments', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('link_expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('account_expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('status', sql`invitation_status_enum`, (col) => col.defaultTo('PENDING'))
    .addColumn('accepted_at', 'timestamptz')
    .execute();

  // Add constraints for guest_invitation
  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT fk_guest_invitation_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT fk_guest_invitation_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT check_guest_link_expires_future 
    CHECK (link_expires_at > created_at)
  `.execute(db);

  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT check_guest_account_expires_future 
    CHECK (account_expires_at > created_at)
  `.execute(db);

  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT check_guest_email_format 
    CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}')
  `.execute(db);

  await sql`
    ALTER TABLE guest_invitation 
    ADD CONSTRAINT check_guest_invitation_code_format 
    CHECK (invitation_code ~* '^[a-zA-Z0-9_-]{10,50}')
  `.execute(db);

  // Create workspace_invitation table
  await db.schema
    .createTable('workspace_invitation')
    .addColumn('invitation_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('invitee_email', 'varchar(255)')
    .addColumn('invitee_user_id', 'uuid')
    .addColumn('invitation_type', sql`workspace_invitation_type_enum`, (col) => col.notNull().defaultTo('INTERNAL_USER'))
    .addColumn('assigned_roles', 'text')
    .addColumn('invitation_sent', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('sent_by', 'uuid', (col) => col.notNull())
    .addColumn('status', sql`invitation_status_enum`, (col) => col.defaultTo('PENDING'))
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('accepted_at', 'timestamptz')
    .execute();

  // Add constraints for workspace_invitation
  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT fk_workspace_invitation_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT fk_workspace_invitation_user 
    FOREIGN KEY (invitee_user_id) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT fk_workspace_invitation_sent_by 
    FOREIGN KEY (sent_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT check_workspace_invitation_expires_future 
    CHECK (expires_at > invitation_sent)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT check_workspace_invitee_provided 
    CHECK ((invitee_email IS NOT NULL) OR (invitee_user_id IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE workspace_invitation 
    ADD CONSTRAINT check_workspace_invitee_email_format 
    CHECK (invitee_email IS NULL OR 
           invitee_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}')
  `.execute(db);

  // Create workspace_data_sharing table
  await db.schema
    .createTable('workspace_data_sharing')
    .addColumn('rule_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('source_workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('shared_with_workspace_id', 'uuid')
    .addColumn('shared_with_tenant_id', 'uuid')
    .addColumn('access_permissions', 'jsonb', (col) => col.defaultTo(sql`'{}'::jsonb`))
    .addColumn('shared_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('shared_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('sharing_context', 'varchar(255)')
    .execute();

  // Add constraints for workspace_data_sharing
  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT fk_workspace_sharing_source 
    FOREIGN KEY (source_workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT fk_workspace_sharing_target_workspace 
    FOREIGN KEY (shared_with_workspace_id) REFERENCES workspace(workspace_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT fk_workspace_sharing_target_tenant 
    FOREIGN KEY (shared_with_tenant_id) REFERENCES tenant(tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT fk_workspace_sharing_shared_by 
    FOREIGN KEY (shared_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT check_workspace_sharing_target 
    CHECK ((shared_with_workspace_id IS NOT NULL) OR (shared_with_tenant_id IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE workspace_data_sharing 
    ADD CONSTRAINT check_workspace_sharing_expires_future 
    CHECK (expires_at IS NULL OR expires_at > shared_at)
  `.execute(db);

  // Create session_management table
  await db.schema
    .createTable('session_management')
    .addColumn('session_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid')
    .addColumn('admin_id', 'uuid')
    .addColumn('session_token', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('ip_address', sql`inet`, (col) => col.notNull())
    .addColumn('user_agent', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('last_activity', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.defaultTo(true))
    .addColumn('device_fingerprint', 'varchar(255)')
    .execute();

  // Add constraints for session_management
  await sql`
    ALTER TABLE session_management 
    ADD CONSTRAINT fk_session_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE session_management 
    ADD CONSTRAINT fk_session_admin 
    FOREIGN KEY (admin_id) REFERENCES intterra_admin(admin_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE session_management 
    ADD CONSTRAINT check_user_or_admin_session 
    CHECK ((user_id IS NOT NULL AND admin_id IS NULL) OR 
           (user_id IS NULL AND admin_id IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE session_management 
    ADD CONSTRAINT check_session_expires_future 
    CHECK (expires_at > created_at)
  `.execute(db);

  await sql`
    ALTER TABLE session_management 
    ADD CONSTRAINT check_session_last_activity 
    CHECK (last_activity >= created_at)
  `.execute(db);

  // Create user_active_session table
  await db.schema
    .createTable('user_active_session')
    .addColumn('session_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid')
    .addColumn('admin_id', 'uuid')
    .addColumn('active_tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('active_workspace_id', 'uuid')
    .addColumn('active_page_id', 'uuid')
    .addColumn('session_token', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('ip_address', sql`inet`, (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('last_activity', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('active', 'boolean', (col) => col.defaultTo(true))
    .addColumn('context_stack', 'jsonb', (col) => col.defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for user_active_session
  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT fk_active_session_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT fk_active_session_admin 
    FOREIGN KEY (admin_id) REFERENCES intterra_admin(admin_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT fk_active_session_tenant 
    FOREIGN KEY (active_tenant_id) REFERENCES tenant(tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT fk_active_session_workspace 
    FOREIGN KEY (active_workspace_id) REFERENCES workspace(workspace_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT fk_active_session_page 
    FOREIGN KEY (active_page_id) REFERENCES page(page_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT check_user_or_admin_active_session 
    CHECK ((user_id IS NOT NULL AND admin_id IS NULL) OR 
           (user_id IS NULL AND admin_id IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE user_active_session 
    ADD CONSTRAINT check_active_session_activity 
    CHECK (last_activity >= created_at)
  `.execute(db);

  // Create password_policy table
  await db.schema
    .createTable('password_policy')
    .addColumn('policy_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('min_length', 'integer', (col) => col.defaultTo(8))
    .addColumn('max_length', 'integer', (col) => col.defaultTo(128))
    .addColumn('require_uppercase', 'boolean', (col) => col.defaultTo(true))
    .addColumn('require_lowercase', 'boolean', (col) => col.defaultTo(true))
    .addColumn('require_numbers', 'boolean', (col) => col.defaultTo(true))
    .addColumn('require_special_chars', 'boolean', (col) => col.defaultTo(false))
    .addColumn('password_history_count', 'integer', (col) => col.defaultTo(3))
    .addColumn('max_age_days', 'integer', (col) => col.defaultTo(90))
    .addColumn('min_age_days', 'integer', (col) => col.defaultTo(1))
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_by', 'uuid', (col) => col.notNull())
    .execute();

  // Add constraints for password_policy
  await sql`
    ALTER TABLE password_policy 
    ADD CONSTRAINT fk_password_policy_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE password_policy 
    ADD CONSTRAINT fk_password_policy_updated_by 
    FOREIGN KEY (updated_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE password_policy 
    ADD CONSTRAINT check_password_length_valid 
    CHECK (min_length > 0 AND max_length >= min_length AND max_length <= 255)
  `.execute(db);

  await sql`
    ALTER TABLE password_policy 
    ADD CONSTRAINT check_password_history_valid 
    CHECK (password_history_count >= 0 AND password_history_count <= 50)
  `.execute(db);

  await sql`
    ALTER TABLE password_policy 
    ADD CONSTRAINT check_password_age_valid 
    CHECK (max_age_days > 0 AND min_age_days >= 0 AND max_age_days > min_age_days)
  `.execute(db);

  // Create security_settings table
  await db.schema
    .createTable('security_settings')
    .addColumn('settings_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('max_failed_attempts', 'integer', (col) => col.defaultTo(5))
    .addColumn('lockout_duration_minutes', 'integer', (col) => col.defaultTo(30))
    .addColumn('require_mfa', 'boolean', (col) => col.defaultTo(false))
    .addColumn('enforce_single_session', 'boolean', (col) => col.defaultTo(false))
    .addColumn('session_timeout_minutes', 'integer', (col) => col.defaultTo(120))
    .addColumn('require_terms_acceptance', 'boolean', (col) => col.defaultTo(false))
    .addColumn('terms_content', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_by', 'uuid', (col) => col.notNull())
    .execute();

  // Add constraints for security_settings
  await sql`
    ALTER TABLE security_settings 
    ADD CONSTRAINT fk_security_settings_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE security_settings 
    ADD CONSTRAINT fk_security_settings_updated_by 
    FOREIGN KEY (updated_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE security_settings 
    ADD CONSTRAINT check_max_failed_attempts_valid 
    CHECK (max_failed_attempts > 0 AND max_failed_attempts <= 20)
  `.execute(db);

  await sql`
    ALTER TABLE security_settings 
    ADD CONSTRAINT check_lockout_duration_valid 
    CHECK (lockout_duration_minutes > 0 AND lockout_duration_minutes <= 1440)
  `.execute(db);

  await sql`
    ALTER TABLE security_settings 
    ADD CONSTRAINT check_session_timeout_valid 
    CHECK (session_timeout_minutes > 0 AND session_timeout_minutes <= 10080)
  `.execute(db);

  // Create mfa_settings table
  await db.schema
    .createTable('mfa_settings')
    .addColumn('mfa_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull())
    .addColumn('mfa_type', sql`mfa_type_enum`, (col) => col.notNull().defaultTo('TOTP'))
    .addColumn('secret_key', 'varchar(255)')
    .addColumn('is_active', 'boolean', (col) => col.defaultTo(false))
    .addColumn('setup_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('backup_codes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('last_used', 'timestamptz')
    .execute();

  // Add constraints for mfa_settings
  await sql`
    ALTER TABLE mfa_settings 
    ADD CONSTRAINT fk_mfa_settings_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE mfa_settings 
    ADD CONSTRAINT unique_user_mfa_type 
    UNIQUE (user_id, mfa_type)
  `.execute(db);

  await sql`
    ALTER TABLE mfa_settings 
    ADD CONSTRAINT check_secret_key_required 
    CHECK ((mfa_type IN ('TOTP', 'HARDWARE_TOKEN') AND secret_key IS NOT NULL) OR 
           (mfa_type IN ('SMS', 'EMAIL', 'BACKUP_CODES')))
  `.execute(db);

  // Create notification_preferences table
  await db.schema
    .createTable('notification_preferences')
    .addColumn('preference_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().unique())
    .addColumn('email_enabled', 'boolean', (col) => col.defaultTo(true))
    .addColumn('sms_enabled', 'boolean', (col) => col.defaultTo(false))
    .addColumn('in_app_enabled', 'boolean', (col) => col.defaultTo(true))
    .addColumn('category_preferences', 'jsonb', (col) =>
      col.defaultTo(sql`'{"security_alerts": {"email": true, "sms": false, "in_app": true}, "system_updates": {"email": true, "sms": false, "in_app": true}, "task_assignments": {"email": true, "sms": false, "in_app": true}, "incident_updates": {"email": false, "sms": false, "in_app": true}}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for notification_preferences
  await sql`
    ALTER TABLE notification_preferences 
    ADD CONSTRAINT fk_notification_preferences_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  // Create  indexes for  tables
  await db.schema.createIndex('idx_user_group_user')
    .on('user_group').column('user_id').execute();

  await db.schema.createIndex('idx_user_group_group')
    .on('user_group').column('group_id').execute();

  await db.schema.createIndex('idx_cross_tenant_member_user')
    .on('cross_tenant_group_member').column('user_id').execute();

  await db.schema.createIndex('idx_cross_tenant_member_group')
    .on('cross_tenant_group_member').column('group_id').execute();

  await db.schema.createIndex('idx_cross_tenant_member_active')
    .on('cross_tenant_group_member').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_workspace_user_access_user')
    .on('workspace_user_access').column('user_id').execute();

  await db.schema.createIndex('idx_workspace_user_access_workspace')
    .on('workspace_user_access').column('workspace_id').execute();

  await db.schema.createIndex('idx_workspace_user_access_active')
    .on('workspace_user_access').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_page_user_access_user')
    .on('page_user_access').column('user_id').execute();

  await db.schema.createIndex('idx_page_user_access_page')
    .on('page_user_access').column('page_id').execute();

  await db.schema.createIndex('idx_page_user_access_active')
    .on('page_user_access').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_session_management_user')
    .on('session_management').column('user_id').execute();

  await db.schema.createIndex('idx_session_management_admin')
    .on('session_management').column('admin_id').execute();

  await db.schema.createIndex('idx_session_management_token')
    .on('session_management').column('session_token').execute();

  await db.schema.createIndex('idx_session_management_active')
    .on('session_management').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_user_active_session_user')
    .on('user_active_session').column('user_id').execute();

  await db.schema.createIndex('idx_user_active_session_admin')
    .on('user_active_session').column('admin_id').execute();

  await db.schema.createIndex('idx_user_active_session_token')
    .on('user_active_session').column('session_token').execute();

  await db.schema.createIndex('idx_user_active_session_tenant')
    .on('user_active_session').column('active_tenant_id').execute();

  await db.schema.createIndex('idx_invitation_link_tenant')
    .on('invitation_link').column('tenant_id').execute();

  await db.schema.createIndex('idx_invitation_link_code')
    .on('invitation_link').column('invitation_code').execute();

  await db.schema.createIndex('idx_invitation_link_active')
    .on('invitation_link').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_guest_invitation_tenant')
    .on('guest_invitation').column('tenant_id').execute();

  await db.schema.createIndex('idx_guest_invitation_code')
    .on('guest_invitation').column('invitation_code').execute();

  await db.schema.createIndex('idx_guest_invitation_status')
    .on('guest_invitation').column('status').execute();

  await db.schema.createIndex('idx_temporary_user_workspace')
    .on('temporary_user').column('workspace_id').execute();

  await db.schema.createIndex('idx_temporary_user_active')
    .on('temporary_user').columns(['active', 'expires_at']).where('active', '=', true).execute();

  await db.schema.createIndex('idx_workspace_invitation_workspace')
    .on('workspace_invitation').column('workspace_id').execute();

  await db.schema.createIndex('idx_workspace_invitation_user')
    .on('workspace_invitation').column('invitee_user_id').execute();

  await db.schema.createIndex('idx_workspace_invitation_status')
    .on('workspace_invitation').column('status').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  // Drop indexes first
  const indexes = [
    'idx_workspace_invitation_status',
    'idx_workspace_invitation_user',
    'idx_workspace_invitation_workspace',
    'idx_temporary_user_active',
    'idx_temporary_user_workspace',
    'idx_guest_invitation_status',
    'idx_guest_invitation_code',
    'idx_guest_invitation_tenant',
    'idx_invitation_link_active',
    'idx_invitation_link_code',
    'idx_invitation_link_tenant',
    'idx_user_active_session_tenant',
    'idx_user_active_session_token',
    'idx_user_active_session_admin',
    'idx_user_active_session_user',
    'idx_session_management_active',
    'idx_session_management_token',
    'idx_session_management_admin',
    'idx_session_management_user',
    'idx_page_user_access_active',
    'idx_page_user_access_page',
    'idx_page_user_access_user',
    'idx_workspace_user_access_active',
    'idx_workspace_user_access_workspace',
    'idx_workspace_user_access_user',
    'idx_cross_tenant_member_active',
    'idx_cross_tenant_member_group',
    'idx_cross_tenant_member_user',
    'idx_user_group_group',
    'idx_user_group_user'
  ];

  for (const index of indexes) {
    await sql`DROP INDEX IF EXISTS ${sql.raw(index)}`.execute(db);
  }

  // Drop tables in reverse dependency order
  const tables = [
    'notification_preferences',
    'mfa_settings',
    'security_settings',
    'password_policy',
    'user_active_session',
    'session_management',
    'workspace_data_sharing',
    'workspace_invitation',
    'guest_invitation',
    'invitation_link',
    'temporary_user',
    'workspace_user_role',
    'workspace_role',
    'page_user_access',
    'workspace_user_access',
    'group_data_access_role',
    'group_role',
    'cross_tenant_group_member',
    'user_group'
  ];

  for (const table of tables) {
    await sql`DROP TABLE IF EXISTS ${sql.raw(table)} CASCADE`.execute(db);

  }
}