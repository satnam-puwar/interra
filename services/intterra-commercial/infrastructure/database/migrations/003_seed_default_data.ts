import type { Kysely} from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Insert default core modules
  await db
    .insertInto('module')
    .values([
      {
        moduleName: 'UserManagement',
        description: 'User account management, authentication, and user lifecycle',
        version: '1.0.0',
        isCoreModule: true,
        active: true
      },
      {
        moduleName: 'RoleManagement',
        description: 'Role-based access control and permission management',
        version: '1.0.0',
        isCoreModule: true,
        active: true
      },
      {
        moduleName: 'PermissionManagement',
        description: 'Permission system and access control framework',
        version: '1.0.0',
        isCoreModule: true,
        active: true
      },
      {
        moduleName: 'TenantManagement',
        description: 'Multi-tenant organization and configuration management',
        version: '1.0.0',
        isCoreModule: true,
        active: true
      },
      {
        moduleName: 'IncidentResponseManagement',
        description: 'Emergency incident management and coordination workflows',
        version: '1.0.0',
        isCoreModule: true,
        active: true
      },
      {
        moduleName: 'WorkspaceManagement',
        description: 'Workspace creation, configuration, and collaboration tools',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'PageManagement',
        description: 'Page and dashboard management within workspaces',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'DataSharing',
        description: 'Cross-tenant data sharing and collaboration',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'GISMapping',
        description: 'Geographic information systems and mapping capabilities',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'AdvancedReporting',
        description: 'Analytics and advanced reporting capabilities',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'CommunicationTools',
        description: 'Internal and external communication and notification systems',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      },
      {
        moduleName: 'SecurityManagement',
        description: 'Security policies, MFA, and audit trail management',
        version: '1.0.0',
        isCoreModule: false,
        active: true
      }
    ])
    .execute();

  // Get module IDs for permission assignment
  const modules = await db
    .selectFrom('module')
    .select(['moduleId', 'moduleName'])
    .execute();

  const moduleMap = modules.reduce((acc, module) => {
    acc[module.moduleName] = module.moduleId;
    return acc;
  }, {} as Record<string, number>);

  // Insert core permissions
  await db
    .insertInto('permission')
    .values([
      // User Management Permissions
      {
        permissionKey: 'user.create',
        name: 'Create User',
        description: 'Create new user accounts',
        moduleId: moduleMap.UserManagement,
        permissionCategory: 'USER_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'user.read',
        name: 'View User',
        description: 'View user account information',
        moduleId: moduleMap.UserManagement,
        permissionCategory: 'USER_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'user.update',
        name: 'Update User',
        description: 'Modify user account information',
        moduleId: moduleMap.UserManagement,
        permissionCategory: 'USER_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'user.delete',
        name: 'Delete User',
        description: 'Delete user accounts',
        moduleId: moduleMap.UserManagement,
        permissionCategory: 'USER_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'user.manage_profiles',
        name: 'Manage User Profiles',
        description: 'Manage detailed user profile information',
        moduleId: moduleMap.UserManagement,
        permissionCategory: 'USER_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },

      // Role Management Permissions
      {
        permissionKey: 'role.create',
        name: 'Create Role',
        description: 'Create new roles',
        moduleId: moduleMap.RoleManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'role.read',
        name: 'View Role',
        description: 'View role information',
        moduleId: moduleMap.RoleManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'role.update',
        name: 'Update Role',
        description: 'Modify role information',
        moduleId: moduleMap.RoleManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'role.delete',
        name: 'Delete Role',
        description: 'Delete roles',
        moduleId: moduleMap.RoleManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'role.assign',
        name: 'Assign Role',
        description: 'Assign roles to users',
        moduleId: moduleMap.RoleManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },

      // Permission Management Permissions
      {
        permissionKey: 'permission.read',
        name: 'View Permission',
        description: 'View permission information',
        moduleId: moduleMap.PermissionManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'permission.assign',
        name: 'Assign Permission',
        description: 'Assign permissions to roles',
        moduleId: moduleMap.PermissionManagement,
        permissionCategory: 'ROLE_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },

      // Tenant Configuration Permissions
      {
        permissionKey: 'tenant.configure',
        name: 'Configure Tenant',
        description: 'Configure tenant settings and preferences',
        moduleId: moduleMap.TenantManagement,
        permissionCategory: 'TENANT_CONFIG',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'tenant.read',
        name: 'View Tenant',
        description: 'View tenant information',
        moduleId: moduleMap.TenantManagement,
        permissionCategory: 'TENANT_CONFIG',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'tenant.manage_modules',
        name: 'Manage Tenant Modules',
        description: 'Enable/disable modules for tenant',
        moduleId: moduleMap.TenantManagement,
        permissionCategory: 'TENANT_CONFIG',
        isCorePermission: true,
        scope: 'TENANT'
      },

      // Workspace Management Permissions
      {
        permissionKey: 'workspace.create',
        name: 'Create Workspace',
        description: 'Create new workspaces',
        moduleId: moduleMap.WorkspaceManagement,
        permissionCategory: 'WORKSPACE_MANAGEMENT',
        isCorePermission: false,
        scope: 'TENANT'
      },
      {
        permissionKey: 'workspace.read',
        name: 'View Workspace',
        description: 'View workspace information',
        moduleId: moduleMap.WorkspaceManagement,
        permissionCategory: 'WORKSPACE_MANAGEMENT',
        isCorePermission: false,
        scope: 'WORKSPACE'
      },
      {
        permissionKey: 'workspace.update',
        name: 'Update Workspace',
        description: 'Modify workspace settings',
        moduleId: moduleMap.WorkspaceManagement,
        permissionCategory: 'WORKSPACE_MANAGEMENT',
        isCorePermission: false,
        scope: 'WORKSPACE'
      },
      {
        permissionKey: 'workspace.delete',
        name: 'Delete Workspace',
        description: 'Delete workspaces',
        moduleId: moduleMap.WorkspaceManagement,
        permissionCategory: 'WORKSPACE_MANAGEMENT',
        isCorePermission: false,
        scope: 'WORKSPACE'
      },
      {
        permissionKey: 'workspace.manage_access',
        name: 'Manage Workspace Access',
        description: 'Manage user access to workspaces',
        moduleId: moduleMap.WorkspaceManagement,
        permissionCategory: 'WORKSPACE_MANAGEMENT',
        isCorePermission: false,
        scope: 'WORKSPACE'
      },

      // Page Management Permissions
      {
        permissionKey: 'page.create',
        name: 'Create Page',
        description: 'Create new pages within workspaces',
        moduleId: moduleMap.PageManagement,
        permissionCategory: 'PAGE_MANAGEMENT',
        isCorePermission: false,
        scope: 'WORKSPACE'
      },
      {
        permissionKey: 'page.read',
        name: 'View Page',
        description: 'View page content',
        moduleId: moduleMap.PageManagement,
        permissionCategory: 'PAGE_MANAGEMENT',
        isCorePermission: false,
        scope: 'PAGE'
      },
      {
        permissionKey: 'page.update',
        name: 'Update Page',
        description: 'Modify page content and settings',
        moduleId: moduleMap.PageManagement,
        permissionCategory: 'PAGE_MANAGEMENT',
        isCorePermission: false,
        scope: 'PAGE'
      },
      {
        permissionKey: 'page.delete',
        name: 'Delete Page',
        description: 'Delete pages',
        moduleId: moduleMap.PageManagement,
        permissionCategory: 'PAGE_MANAGEMENT',
        isCorePermission: false,
        scope: 'PAGE'
      },

      // Incident Management Permissions
      {
        permissionKey: 'incident.create',
        name: 'Create Incident',
        description: 'Create new incident reports',
        moduleId: moduleMap.IncidentResponseManagement,
        permissionCategory: 'INCIDENT_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'incident.read',
        name: 'View Incident',
        description: 'View incident information',
        moduleId: moduleMap.IncidentResponseManagement,
        permissionCategory: 'INCIDENT_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'incident.update',
        name: 'Update Incident',
        description: 'Modify incident information',
        moduleId: moduleMap.IncidentResponseManagement,
        permissionCategory: 'INCIDENT_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'incident.manage',
        name: 'Manage Incident',
        description: 'Full incident management capabilities',
        moduleId: moduleMap.IncidentResponseManagement,
        permissionCategory: 'INCIDENT_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },
      {
        permissionKey: 'incident.command',
        name: 'Incident Command',
        description: 'Incident command and control operations',
        moduleId: moduleMap.IncidentResponseManagement,
        permissionCategory: 'INCIDENT_MANAGEMENT',
        isCorePermission: true,
        scope: 'TENANT'
      },

      // Data Sharing Permissions
      {
        permissionKey: 'data.share',
        name: 'Share Data',
        description: 'Share data with other tenants or workspaces',
        moduleId: moduleMap.DataSharing,
        permissionCategory: 'DATA_SHARING',
        isCorePermission: false,
        scope: 'TENANT'
      },
      {
        permissionKey: 'data.receive',
        name: 'Receive Shared Data',
        description: 'Access data shared from other sources',
        moduleId: moduleMap.DataSharing,
        permissionCategory: 'DATA_SHARING',
        isCorePermission: false,
        scope: 'TENANT'
      },

      // GIS Mapping Permissions
      {
        permissionKey: 'gis.view',
        name: 'View GIS Maps',
        description: 'View geographic maps and data',
        moduleId: moduleMap.GISMapping,
        permissionCategory: 'GIS_MAPPING',
        isCorePermission: false,
        scope: 'TENANT'
      },
      {
        permissionKey: 'gis.edit',
        name: 'Edit GIS Data',
        description: 'Modify geographic data and layers',
        moduleId: moduleMap.GISMapping,
        permissionCategory: 'GIS_MAPPING',
        isCorePermission: false,
        scope: 'TENANT'
      },

      // Platform Admin Permissions (Global)
      {
        permissionKey: 'platform.admin',
        name: 'Platform Administration',
        description: 'Full platform administration capabilities',
        moduleId: null,
        permissionCategory: 'PLATFORM_ADMIN',
        isCorePermission: true,
        scope: 'GLOBAL'
      },
      {
        permissionKey: 'platform.tenant_management',
        name: 'Tenant Management',
        description: 'Create and manage tenant organizations',
        moduleId: null,
        permissionCategory: 'PLATFORM_ADMIN',
        isCorePermission: true,
        scope: 'GLOBAL'
      }
    ])
    .execute();

  // Insert default system roles
  await db
    .insertInto('role')
    .values([
      {
        name: 'Platform Administrator',
        description: 'Full platform administration with global access',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'GLOBAL'
      },
      {
        name: 'Tenant Administrator',
        description: 'Full administration within tenant scope',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: true,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Tenant Manager',
        description: 'Tenant management with limited administrative access',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'User Manager',
        description: 'User and role management within tenant',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Incident Commander',
        description: 'Incident command and control operations',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Dispatcher',
        description: 'Incident response coordination and dispatch',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Field User',
        description: 'Field operations and data collection',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Analyst',
        description: 'Data analysis and reporting capabilities',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Standard User',
        description: 'Basic user access with read permissions',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: true,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Read Only User',
        description: 'Read-only access to assigned resources',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      },
      {
        name: 'Guest User',
        description: 'Limited guest access for external users',
        roleType: 'SYSTEM_DEFAULT',
        isDefault: false,
        isSystemRole: true,
        tenantId: null,
        scope: 'TENANT'
      }
    ])
    .execute();

  // Get role and permission IDs for assignments
  const roles = await db
    .selectFrom('role')
    .select(['roleId', 'name'])
    .where('isSystemRole', '=', true)
    .execute();

  const permissions = await db
    .selectFrom('permission')
    .select(['permissionId', 'permissionKey'])
    .execute();

  const roleMap = roles.reduce((acc, role) => {
    acc[role.name] = role.roleId;
    return acc;
  }, {} as Record<string, number>);

  const permissionMap = permissions.reduce((acc, permission) => {
    acc[permission.permissionKey] = permission.permissionId;
    return acc;
  }, {} as Record<string, number>);

  // Assign permissions to default roles
  const rolePermissionAssignments = [
    // Platform Administrator - All permissions
    ...permissions.map(p => ({
      roleId: roleMap['Platform Administrator'],
      permissionId: p.permissionId,
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Tenant Administrator - All tenant-scoped permissions
    ...[
      'user.create', 'user.read', 'user.update', 'user.delete', 'user.manage_profiles',
      'role.create', 'role.read', 'role.update', 'role.delete', 'role.assign',
      'permission.read', 'permission.assign',
      'tenant.configure', 'tenant.read', 'tenant.manage_modules',
      'workspace.create', 'workspace.read', 'workspace.update', 'workspace.delete', 'workspace.manage_access',
      'page.create', 'page.read', 'page.update', 'page.delete',
      'incident.create', 'incident.read', 'incident.update', 'incident.manage', 'incident.command',
      'data.share', 'data.receive',
      'gis.view', 'gis.edit'
    ].map(permKey => ({
      roleId: roleMap['Tenant Administrator'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // User Manager - User and role management
    ...[
      'user.create', 'user.read', 'user.update', 'user.manage_profiles',
      'role.read', 'role.assign',
      'permission.read'
    ].map(permKey => ({
      roleId: roleMap['User Manager'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Incident Commander - Full incident management
    ...[
      'incident.create', 'incident.read', 'incident.update', 'incident.manage', 'incident.command',
      'workspace.create', 'workspace.read', 'workspace.update', 'workspace.manage_access',
      'page.create', 'page.read', 'page.update',
      'gis.view', 'gis.edit',
      'data.share', 'data.receive'
    ].map(permKey => ({
      roleId: roleMap['Incident Commander'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Dispatcher - Incident coordination
    ...[
      'incident.create', 'incident.read', 'incident.update',
      'workspace.read', 'workspace.update',
      'page.read', 'page.update',
      'gis.view'
    ].map(permKey => ({
      roleId: roleMap.Dispatcher,
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Field User - Basic operations
    ...[
      'incident.read', 'incident.update',
      'workspace.read',
      'page.read',
      'gis.view'
    ].map(permKey => ({
      roleId: roleMap['Field User'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Analyst - Analysis and reporting
    ...[
      'incident.read',
      'workspace.read',
      'page.read',
      'gis.view',
      'data.receive'
    ].map(permKey => ({
      roleId: roleMap.Analyst,
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Standard User - Basic read access
    ...[
      'workspace.read',
      'page.read',
      'incident.read'
    ].map(permKey => ({
      roleId: roleMap['Standard User'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Read Only User - Limited read access
    ...[
      'workspace.read',
      'page.read'
    ].map(permKey => ({
      roleId: roleMap['Read Only User'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    })),

    // Guest User - Very limited access
    ...[
      'workspace.read',
      'page.read'
    ].map(permKey => ({
      roleId: roleMap['Guest User'],
      permissionId: permissionMap[permKey],
      grantSource: 'SYSTEM_DEFAULT' as const
    }))
  ];

  // Insert role-permission assignments
  await db
    .insertInto('rolePermission')
    .values(rolePermissionAssignments)
    .execute();

  console.log('Default data seeded successfully!');
  console.log(`Created ${modules.length} modules`);
  console.log(`Created ${permissions.length} permissions`);
  console.log(`Created ${roles.length} default roles`);
  console.log(`Created ${rolePermissionAssignments.length} role-permission assignments`);
}

export async function down(db: Kysely<any>): Promise<void> {
  // Delete in reverse order of dependencies

  // Delete role-permission assignments
  await db
    .deleteFrom('rolePermission')
    .where('grantSource', '=', 'SYSTEM_DEFAULT')
    .execute();

  // Delete default roles
  await db
    .deleteFrom('role')
    .where('isSystemRole', '=', true)
    .execute();

  // Delete permissions
  await db
    .deleteFrom('permission')
    .execute();

  // Delete modules
  await db
    .deleteFrom('module')
    .execute();

  console.log('Default data removed successfully!');
}