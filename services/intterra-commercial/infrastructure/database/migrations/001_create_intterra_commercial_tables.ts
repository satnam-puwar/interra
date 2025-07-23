import type { Kysely} from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Enable UUID extension
  await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`.execute(db);

  // Create function to automatically update updated_at timestamp
  await sql`
    CREATE OR REPLACE FUNCTION update_updated_at_column()
    RETURNS TRIGGER AS $$
    BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
    END;
    $$ language 'plpgsql'
  `.execute(db);

  // Create ENUM types
  await sql`
    CREATE TYPE admin_level_enum AS ENUM (
      'GLOBAL_ADMIN',
      'PLATFORM_MANAGER',
      'TENANT_SUPPORT',
      'MODULE_DEVELOPER',
      'BILLING_ADMIN'
    )
  `.execute(db);

  await sql`
    CREATE TYPE staff_access_level_enum AS ENUM (
      'FULL_ACCESS',
      'SUPPORT_ACCESS',
      'READ_ONLY_ACCESS',
      'BILLING_ACCESS',
      'MODULE_ACCESS'
    )
  `.execute(db);

  await sql`
    CREATE TYPE user_type_enum AS ENUM (
      'TENANT_ADMIN',
      'TENANT_MANAGER',
      'USER_MANAGER',
      'DISPATCHER',
      'FIELD_USER',
      'ANALYST',
      'STANDARD_USER',
      'READ_ONLY_USER',
      'GUEST',
      'EXTERNAL_PARTNER'
    )
  `.execute(db);

  await sql`
    CREATE TYPE role_type_enum AS ENUM (
      'SYSTEM_DEFAULT',
      'MODULE_DEFAULT',
      'TENANT_CUSTOM'
    )
  `.execute(db);

  await sql`
    CREATE TYPE permission_category_enum AS ENUM (
      'USER_MANAGEMENT',
      'ROLE_MANAGEMENT',
      'TENANT_CONFIG',
      'PLATFORM_ADMIN',
      'DATA_SHARING',
      'INCIDENT_MANAGEMENT',
      'GIS_MAPPING',
      'WORKSPACE_MANAGEMENT',
      'PAGE_MANAGEMENT'
    )
  `.execute(db);

  await sql`
    CREATE TYPE permission_scope_enum AS ENUM (
      'GLOBAL',
      'TENANT',
      'WORKSPACE',
      'PAGE'
    )
  `.execute(db);

  await sql`
    CREATE TYPE group_type_enum AS ENUM (
      'INTERNAL',
      'CROSS_TENANT',
      'REGIONAL',
      'PROJECT_BASED',
      'TEMPORARY'
    )
  `.execute(db);

  await sql`
    CREATE TYPE workspace_type_enum AS ENUM (
      'INCIDENT_RESPONSE',
      'DAILY_OPERATIONS',
      'TRAINING',
      'PROJECT_BASED',
      'MUTUAL_AID',
      'EMERGENCY_COORDINATION'
    )
  `.execute(db);

  await sql`
    CREATE TYPE page_type_enum AS ENUM (
      'DASHBOARD',
      'COMMAND_CONTROL',
      'OPERATIONAL',
      'PUBLIC_INFO',
      'PLANNING',
      'ANALYSIS',
      'COMMUNICATION'
    )
  `.execute(db);

  await sql`
    CREATE TYPE workspace_access_type_enum AS ENUM (
      'OWNER',
      'INVITED_PARTICIPANT',
      'INTER_AGENCY_COORDINATOR',
      'TEMPORARY_ACCESS',
      'OBSERVER',
      'SUPPORT_STAFF'
    )
  `.execute(db);

  await sql`
    CREATE TYPE page_access_level_enum AS ENUM (
      'FULL_ACCESS',
      'EDIT_ACCESS',
      'VIEW_ONLY',
      'RESTRICTED_VIEW',
      'COORDINATOR_ACCESS'
    )
  `.execute(db);

  await sql`
    CREATE TYPE invitation_type_enum AS ENUM (
      'REUSABLE',
      'SINGLE_USE',
      'TIME_LIMITED',
      'ROLE_SPECIFIC'
    )
  `.execute(db);

  await sql`
    CREATE TYPE invitation_status_enum AS ENUM (
      'PENDING',
      'ACCEPTED',
      'EXPIRED',
      'REVOKED',
      'DECLINED'
    )
  `.execute(db);

  await sql`
    CREATE TYPE workspace_invitation_type_enum AS ENUM (
      'INTERNAL_USER',
      'EXTERNAL_AGENCY',
      'TEMPORARY_USER',
      'MUTUAL_AID_REQUEST',
      'TRAINING_PARTICIPANT'
    )
  `.execute(db);

  await sql`
    CREATE TYPE mfa_type_enum AS ENUM (
      'TOTP',
      'SMS',
      'EMAIL',
      'HARDWARE_TOKEN',
      'BACKUP_CODES'
    )
  `.execute(db);

  await sql`
    CREATE TYPE membership_status_enum AS ENUM (
      'ACTIVE',
      'PENDING_APPROVAL',
      'SUSPENDED',
      'EXPIRED',
      'REVOKED'
    )
  `.execute(db);

  await sql`
    CREATE TYPE grant_source_enum AS ENUM (
      'SYSTEM_DEFAULT',
      'MODULE_AUTO_ASSIGNMENT',
      'TENANT_CUSTOM',
      'MANUAL_ASSIGNMENT'
    )
  `.execute(db);

  await sql`
    CREATE TYPE assignment_context_enum AS ENUM (
      'PRIMARY_TENANT',
      'CROSS_TENANT_COLLABORATION',
      'MUTUAL_AID',
      'TRAINING',
      'TEMPORARY_ASSIGNMENT',
      'INTTERRA_STAFF_ACCESS'
    )
  `.execute(db);

  // Create intterra_admin table
  await db.schema
    .createTable('intterra_admin')
    .addColumn('admin_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('fusion_auth_user_id', 'varchar(36)', (col) => col.notNull().unique())
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('first_name', 'varchar(255)', (col) => col.notNull())
    .addColumn('last_name', 'varchar(255)', (col) => col.notNull())
    .addColumn('admin_level', sql`admin_level_enum`, (col) => col.notNull().defaultTo('PLATFORM_MANAGER'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_by', 'uuid')
    .addColumn('notes', 'text')
    .execute();

  // Add foreign key constraint for intterra_admin
  await sql`
    ALTER TABLE intterra_admin 
    ADD CONSTRAINT fk_intterra_admin_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_intterra_admin_updated_at 
    BEFORE UPDATE ON intterra_admin 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create tenant table
  await db.schema
    .createTable('tenant')
    .addColumn('tenant_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('admin_email', 'varchar(255)', (col) => col.notNull())
    .addColumn('phone', 'varchar(255)')
    .addColumn('address', 'varchar(255)')
    .addColumn('description', 'text')
    .addColumn('domain', 'varchar(255)', (col) => col.unique())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by_admin', 'uuid', (col) => col.notNull())
    .addColumn('configuration_settings', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for tenant
  await sql`
    ALTER TABLE tenant 
    ADD CONSTRAINT fk_tenant_created_by_admin 
    FOREIGN KEY (created_by_admin) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  await sql`
    ALTER TABLE tenant 
    ADD CONSTRAINT check_tenant_name_length 
    CHECK (LENGTH(name) >= 2)
  `.execute(db);

  await sql`
    ALTER TABLE tenant 
    ADD CONSTRAINT check_domain_format 
    CHECK (domain IS NULL OR domain ~* '^[a-z0-9.-]+\\.[a-z]{2,}$')
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_tenant_updated_at 
    BEFORE UPDATE ON tenant 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create intterra_staff_tenant_access table
  await db.schema
    .createTable('intterra_staff_tenant_access')
    .addColumn('access_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('staff_admin_id', 'uuid', (col) => col.notNull())
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('access_level', sql`staff_access_level_enum`, (col) => col.notNull().defaultTo('SUPPORT_ACCESS'))
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('granted_by', 'uuid', (col) => col.notNull())
    .addColumn('expires_at', 'timestamptz')
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('access_reason', 'text')
    .addColumn('access_restrictions', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for intterra_staff_tenant_access
  await sql`
    ALTER TABLE intterra_staff_tenant_access 
    ADD CONSTRAINT fk_staff_access_admin 
    FOREIGN KEY (staff_admin_id) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  await sql`
    ALTER TABLE intterra_staff_tenant_access 
    ADD CONSTRAINT fk_staff_access_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE intterra_staff_tenant_access 
    ADD CONSTRAINT fk_staff_access_granted_by 
    FOREIGN KEY (granted_by) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  await sql`
    ALTER TABLE intterra_staff_tenant_access 
    ADD CONSTRAINT unique_staff_tenant_access 
    UNIQUE (staff_admin_id, tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE intterra_staff_tenant_access 
    ADD CONSTRAINT check_staff_access_expires_future 
    CHECK (expires_at IS NULL OR expires_at > granted_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_intterra_staff_tenant_access_updated_at 
    BEFORE UPDATE ON intterra_staff_tenant_access 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create module table
  await db.schema
    .createTable('module')
    .addColumn('module_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('module_name', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('description', 'text')
    .addColumn('version', 'varchar(20)', (col) => col.notNull().defaultTo('1.0.0'))
    .addColumn('is_core_module', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  // Add constraints for module
  await sql`
    ALTER TABLE module 
    ADD CONSTRAINT check_module_name_format 
    CHECK (module_name ~* '^[A-Za-z][A-Za-z0-9_]*$')
  `.execute(db);

  await sql`
    ALTER TABLE module 
    ADD CONSTRAINT check_version_format 
    CHECK (version ~* '^\\d+\\.\\d+\\.\\d+$')
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_module_updated_at 
    BEFORE UPDATE ON module 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create tenant_module table
  await db.schema
    .createTable('tenant_module')
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('module_id', 'uuid', (col) => col.notNull())
    .addColumn('enabled_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('configuration', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('enabled_by', 'uuid', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add primary key and constraints for tenant_module
  await sql`
    ALTER TABLE tenant_module 
    ADD PRIMARY KEY (tenant_id, module_id)
  `.execute(db);

  await sql`
    ALTER TABLE tenant_module 
    ADD CONSTRAINT fk_tenant_module_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE tenant_module 
    ADD CONSTRAINT fk_tenant_module_module 
    FOREIGN KEY (module_id) REFERENCES module(module_id)
  `.execute(db);

  await sql`
    ALTER TABLE tenant_module 
    ADD CONSTRAINT fk_tenant_module_enabled_by 
    FOREIGN KEY (enabled_by) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_tenant_module_updated_at 
    BEFORE UPDATE ON tenant_module 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create permission table
  await db.schema
    .createTable('permission')
    .addColumn('permission_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('permission_key', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('module_id', 'uuid')
    .addColumn('permission_category', sql`permission_category_enum`, (col) => col.notNull().defaultTo('USER_MANAGEMENT'))
    .addColumn('is_core_permission', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('scope', sql`permission_scope_enum`, (col) => col.defaultTo('TENANT'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for permission
  await sql`
    ALTER TABLE permission 
    ADD CONSTRAINT fk_permission_module 
    FOREIGN KEY (module_id) REFERENCES module(module_id)
  `.execute(db);

  await sql`
    ALTER TABLE permission 
    ADD CONSTRAINT check_permission_key_format 
    CHECK (permission_key ~* '^[a-z][a-z0-9_.]*[a-z0-9]$')
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_permission_updated_at 
    BEFORE UPDATE ON permission 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create role table
  await db.schema
    .createTable('role')
    .addColumn('role_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('name', 'varchar(100)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('role_type', sql`role_type_enum`, (col) => col.notNull().defaultTo('TENANT_CUSTOM'))
    .addColumn('is_default', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('is_system_role', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('tenant_id', 'uuid')
    .addColumn('scope', sql`permission_scope_enum`, (col) => col.defaultTo('TENANT'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by', 'uuid')
    .execute();

  // Add constraints for role
  await sql`
    ALTER TABLE role 
    ADD CONSTRAINT fk_role_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE role 
    ADD CONSTRAINT fk_role_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  await sql`
    ALTER TABLE role 
    ADD CONSTRAINT check_role_name_length 
    CHECK (LENGTH(name) >= 2)
  `.execute(db);

  await sql`
    ALTER TABLE role 
    ADD CONSTRAINT unique_role_per_tenant 
    UNIQUE (name, tenant_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_role_updated_at 
    BEFORE UPDATE ON role 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create role_permission table
  await db.schema
    .createTable('role_permission')
    .addColumn('role_id', 'uuid', (col) => col.notNull())
    .addColumn('permission_id', 'uuid', (col) => col.notNull())
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('granted_by', 'uuid')
    .addColumn('is_module_granted', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('grant_source', sql`grant_source_enum`, (col) => col.notNull().defaultTo('MANUAL_ASSIGNMENT'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add primary key and constraints for role_permission
  await sql`
    ALTER TABLE role_permission 
    ADD PRIMARY KEY (role_id, permission_id)
  `.execute(db);

  await sql`
    ALTER TABLE role_permission 
    ADD CONSTRAINT fk_role_permission_role 
    FOREIGN KEY (role_id) REFERENCES role(role_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE role_permission 
    ADD CONSTRAINT fk_role_permission_permission 
    FOREIGN KEY (permission_id) REFERENCES permission(permission_id)
  `.execute(db);

  await sql`
    ALTER TABLE role_permission 
    ADD CONSTRAINT fk_role_permission_granted_by 
    FOREIGN KEY (granted_by) REFERENCES intterra_admin(admin_id)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_role_permission_updated_at 
    BEFORE UPDATE ON role_permission 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create intterra_user table
  await db.schema
    .createTable('intterra_user')
    .addColumn('user_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('fusion_auth_user_id', 'varchar(36)', (col) => col.notNull().unique())
    .addColumn('primary_tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('first_name', 'varchar(255)', (col) => col.notNull())
    .addColumn('last_name', 'varchar(255)', (col) => col.notNull())
    .addColumn('user_type', sql`user_type_enum`, (col) => col.notNull().defaultTo('STANDARD_USER'))
    .addColumn('title', 'varchar(100)')
    .addColumn('agency', 'varchar(255)')
    .addColumn('primary_phone', 'varchar(20)')
    .addColumn('secondary_phone', 'varchar(20)')
    .addColumn('skills', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('is_guest', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('guest_expiry', 'timestamptz')
    .addColumn('communication_preferences', 'jsonb', (col) =>
      col.notNull().defaultTo(sql`'{"email_enabled": true, "sms_enabled": false, "in_app_enabled": true}'::jsonb`))
    .execute();

  // Add constraints for intterra_user
  await sql`
    ALTER TABLE intterra_user 
    ADD CONSTRAINT fk_intterra_user_primary_tenant 
    FOREIGN KEY (primary_tenant_id) REFERENCES tenant(tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE intterra_user 
    ADD CONSTRAINT check_guest_expiry_logic 
    CHECK ((is_guest = FALSE AND guest_expiry IS NULL) OR 
           (is_guest = TRUE AND guest_expiry IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE intterra_user 
    ADD CONSTRAINT check_phone_format 
    CHECK (primary_phone IS NULL OR primary_phone ~* '^\\+?[1-9]\\d{1,14}$')
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_intterra_user_updated_at 
    BEFORE UPDATE ON intterra_user 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create user_role_assignment table
  await db.schema
    .createTable('user_role_assignment')
    .addColumn('assignment_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid')
    .addColumn('admin_id', 'uuid')
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('role_id', 'uuid', (col) => col.notNull())
    .addColumn('assigned_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('assigned_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('assignment_context', sql`assignment_context_enum`, (col) => col.notNull().defaultTo('PRIMARY_TENANT'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .execute();

  // Add constraints for user_role_assignment
  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT fk_user_role_assignment_user 
    FOREIGN KEY (user_id) REFERENCES intterra_user(user_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT fk_user_role_assignment_admin 
    FOREIGN KEY (admin_id) REFERENCES intterra_admin(admin_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT fk_user_role_assignment_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT fk_user_role_assignment_role 
    FOREIGN KEY (role_id) REFERENCES role(role_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT check_user_or_admin_assigned 
    CHECK ((user_id IS NOT NULL AND admin_id IS NULL) OR 
           (user_id IS NULL AND admin_id IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT unique_user_role_per_tenant 
    UNIQUE (user_id, tenant_id, role_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT unique_admin_role_per_tenant 
    UNIQUE (admin_id, tenant_id, role_id)
  `.execute(db);

  await sql`
    ALTER TABLE user_role_assignment 
    ADD CONSTRAINT check_expires_at_future 
    CHECK (expires_at IS NULL OR expires_at > assigned_at)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_user_role_assignment_updated_at 
    BEFORE UPDATE ON user_role_assignment 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create "group" table (quoted because group is a reserved word)
  await db.schema
    .createTable('group')
    .addColumn('group_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('group_type', sql`group_type_enum`, (col) => col.defaultTo('INTERNAL'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('allow_external_members', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('group_settings', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for group
  await sql`
    ALTER TABLE "group" 
    ADD CONSTRAINT fk_group_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE "group" 
    ADD CONSTRAINT fk_group_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE "group" 
    ADD CONSTRAINT unique_group_name_per_tenant 
    UNIQUE (name, tenant_id)
  `.execute(db);

  await sql`
    ALTER TABLE "group" 
    ADD CONSTRAINT check_group_name_length 
    CHECK (LENGTH(name) >= 2)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_group_updated_at 
    BEFORE UPDATE ON "group" 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create workspace table
  await db.schema
    .createTable('workspace')
    .addColumn('workspace_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('tenant_id', 'uuid', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('workspace_type', sql`workspace_type_enum`, (col) => col.notNull().defaultTo('DAILY_OPERATIONS'))
    .addColumn('business_use_case', 'text')
    .addColumn('is_temporary', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('expires_at', 'timestamptz')
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('workspace_settings', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('security_context', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for workspace
  await sql`
    ALTER TABLE workspace 
    ADD CONSTRAINT fk_workspace_tenant 
    FOREIGN KEY (tenant_id) REFERENCES tenant(tenant_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE workspace 
    ADD CONSTRAINT fk_workspace_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE workspace 
    ADD CONSTRAINT unique_workspace_name_per_tenant 
    UNIQUE (tenant_id, name)
  `.execute(db);

  await sql`
    ALTER TABLE workspace 
    ADD CONSTRAINT check_temporary_workspace_expiry 
    CHECK ((is_temporary = FALSE AND expires_at IS NULL) OR 
           (is_temporary = TRUE AND expires_at IS NOT NULL))
  `.execute(db);

  await sql`
    ALTER TABLE workspace 
    ADD CONSTRAINT check_workspace_name_length 
    CHECK (LENGTH(name) >= 2)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_workspace_updated_at 
    BEFORE UPDATE ON workspace 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create page table
  await db.schema
    .createTable('page')
    .addColumn('page_id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('page_type', sql`page_type_enum`, (col) => col.notNull().defaultTo('DASHBOARD'))
    .addColumn('content_configuration', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('visualization_config', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('display_order', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('page_settings', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // Add constraints for page
  await sql`
    ALTER TABLE page 
    ADD CONSTRAINT fk_page_workspace 
    FOREIGN KEY (workspace_id) REFERENCES workspace(workspace_id) ON DELETE CASCADE
  `.execute(db);

  await sql`
    ALTER TABLE page 
    ADD CONSTRAINT fk_page_created_by 
    FOREIGN KEY (created_by) REFERENCES intterra_user(user_id)
  `.execute(db);

  await sql`
    ALTER TABLE page 
    ADD CONSTRAINT unique_page_name_per_workspace 
    UNIQUE (workspace_id, name)
  `.execute(db);

  await sql`
    ALTER TABLE page 
    ADD CONSTRAINT check_display_order_positive 
    CHECK (display_order > 0)
  `.execute(db);

  await sql`
    ALTER TABLE page 
    ADD CONSTRAINT check_page_name_length 
    CHECK (LENGTH(name) >= 1)
  `.execute(db);

  // Add trigger for updated_at
  await sql`
    CREATE TRIGGER update_page_updated_at 
    BEFORE UPDATE ON page 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // Create indexes for performance optimization

  // Primary lookup indexes
  await db.schema.createIndex('idx_intterra_user_fusion_auth')
    .on('intterra_user').column('fusion_auth_user_id').execute();

  await db.schema.createIndex('idx_intterra_user_primary_tenant')
    .on('intterra_user').column('primary_tenant_id').execute();

  await db.schema.createIndex('idx_intterra_user_active')
    .on('intterra_user').column('active').where('active', '=', true).execute();

  // Intterra admin indexes
  await db.schema.createIndex('idx_intterra_admin_fusion_auth')
    .on('intterra_admin').column('fusion_auth_user_id').execute();

  await db.schema.createIndex('idx_intterra_admin_level')
    .on('intterra_admin').column('admin_level').execute();

  await db.schema.createIndex('idx_intterra_admin_active')
    .on('intterra_admin').column('active').where('active', '=', true).execute();

  // Staff tenant access indexes
  await db.schema.createIndex('idx_staff_access_admin')
    .on('intterra_staff_tenant_access').column('staff_admin_id').execute();

  await db.schema.createIndex('idx_staff_access_tenant')
    .on('intterra_staff_tenant_access').column('tenant_id').execute();

  await db.schema.createIndex('idx_staff_access_active')
    .on('intterra_staff_tenant_access').columns(['active', 'expires_at']).where('active', '=', true).execute();

  // Unified role assignment indexes
  await db.schema.createIndex('idx_user_role_assignment_user_tenant')
    .on('user_role_assignment').columns(['user_id', 'tenant_id']).execute();

  await db.schema.createIndex('idx_user_role_assignment_admin_tenant')
    .on('user_role_assignment').columns(['admin_id', 'tenant_id']).execute();

  await db.schema.createIndex('idx_user_role_assignment_active')
    .on('user_role_assignment').columns(['active', 'expires_at']).where('active', '=', true).execute();

  // Permission resolution indexes
  await db.schema.createIndex('idx_role_permission_role')
    .on('role_permission').column('role_id').execute();

  await db.schema.createIndex('idx_permission_module')
    .on('permission').column('module_id').execute();

  await db.schema.createIndex('idx_permission_category')
    .on('permission').column('permission_category').execute();

  // Workspace and page access indexes
  await db.schema.createIndex('idx_workspace_tenant')
    .on('workspace').column('tenant_id').execute();

  await db.schema.createIndex('idx_workspace_active')
    .on('workspace').column('active').where('active', '=', true).execute();

  await db.schema.createIndex('idx_workspace_temporary')
    .on('workspace').columns(['is_temporary', 'expires_at']).where('is_temporary', '=', true).execute();

  await db.schema.createIndex('idx_page_workspace')
    .on('page').column('workspace_id').execute();

  await db.schema.createIndex('idx_page_active')
    .on('page').column('active').where('active', '=', true).execute();

  // Group indexes
  await db.schema.createIndex('idx_group_tenant')
    .on('group').column('tenant_id').execute();

  // Additional UUID indexes for better performance
  await db.schema.createIndex('idx_tenant_created_by_admin')
    .on('tenant').column('created_by_admin').execute();

  await db.schema.createIndex('idx_permission_module_id')
    .on('permission').column('module_id').execute();

  await db.schema.createIndex('idx_role_tenant_id')
    .on('role').column('tenant_id').execute();

  await db.schema.createIndex('idx_role_created_by')
    .on('role').column('created_by').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  // Drop indexes first
  const indexes = [
    'idx_role_created_by',
    'idx_role_tenant_id',
    'idx_permission_module_id',
    'idx_tenant_created_by_admin',
    'idx_group_tenant',
    'idx_page_active',
    'idx_page_workspace',
    'idx_workspace_temporary',
    'idx_workspace_active',
    'idx_workspace_tenant',
    'idx_permission_category',
    'idx_permission_module',
    'idx_role_permission_role',
    'idx_user_role_assignment_active',
    'idx_user_role_assignment_admin_tenant',
    'idx_user_role_assignment_user_tenant',
    'idx_staff_access_active',
    'idx_staff_access_tenant',
    'idx_staff_access_admin',
    'idx_intterra_admin_active',
    'idx_intterra_admin_level',
    'idx_intterra_admin_fusion_auth',
    'idx_intterra_user_active',
    'idx_intterra_user_primary_tenant',
    'idx_intterra_user_fusion_auth'
  ];

  for (const index of indexes) {
    await sql`DROP INDEX IF EXISTS ${sql.raw(index)}`.execute(db);
  }

  // Drop triggers
  const triggers = [
    { name: 'update_page_updated_at', tableName: 'page' },
    { name: 'update_workspace_updated_at', tableName: 'workspace' },
    { name: 'update_group_updated_at', tableName: '"group"' }, // Explicitly quote the table name here
    { name: 'update_user_role_assignment_updated_at', tableName: 'user_role_assignment' },
    { name: 'update_intterra_user_updated_at', tableName: 'intterra_user' },
    { name: 'update_role_permission_updated_at', tableName: 'role_permission' },
    { name: 'update_role_updated_at', tableName: 'role' },
    { name: 'update_permission_updated_at', tableName: 'permission' },
    { name: 'update_tenant_module_updated_at', tableName: 'tenant_module' },
    { name: 'update_module_updated_at', tableName: 'module' },
    { name: 'update_intterra_staff_tenant_access_updated_at', tableName: 'intterra_staff_tenant_access' },
    { name: 'update_tenant_updated_at', tableName: 'tenant' },
    { name: 'update_intterra_admin_updated_at', tableName: 'intterra_admin' }
  ];

  for (const triggerInfo of triggers) {
    // Use sql.raw for both trigger name and the explicitly quoted table name
    await sql`DROP TRIGGER IF EXISTS ${sql.raw(triggerInfo.name)} ON ${sql.raw(triggerInfo.tableName)}`.execute(db);
  }

  // Drop tables in reverse dependency order
  const tables = [
    'page',
    'workspace',
    '"group"', // Re-introducing and explicitly quoting 'group' for dropping
    'user_role_assignment',
    'intterra_user',
    'role_permission',
    'role',
    'permission',
    'tenant_module',
    'module',
    'intterra_staff_tenant_access',
    'tenant',
    'intterra_admin'
  ];

  for (const table of tables) {
    // Use sql.raw to directly insert the table name, which is already quoted if it's a reserved keyword.
    await sql`DROP TABLE IF EXISTS ${sql.raw(table)} CASCADE`.execute(db);
  }

  // Drop function
  await sql`DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE`.execute(db);

  // Drop enum types
  const enums = [
    'assignment_context_enum',
    'grant_source_enum',
    'membership_status_enum',
    'mfa_type_enum',
    'workspace_invitation_type_enum',
    'invitation_status_enum',
    'invitation_type_enum',
    'page_access_level_enum',
    'workspace_access_type_enum',
    'page_type_enum',
    'workspace_type_enum',
    'group_type_enum',
    'permission_scope_enum',
    'permission_category_enum',
    'role_type_enum',
    'user_type_enum',
    'staff_access_level_enum',
    'admin_level_enum'
  ];

  for (const enumType of enums) {
    await sql`DROP TYPE IF EXISTS ${sql.raw(enumType)} CASCADE`.execute(db);
  }
}