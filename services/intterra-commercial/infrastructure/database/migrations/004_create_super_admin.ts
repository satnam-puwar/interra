import type { Kysely} from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Create the Super Admin in Intterra Admin table
  const superAdmin = await db
    .insertInto('intterraAdmin')
    .values({
      fusionAuthUserId: '67ec2f55-d7ff-4e60-8a7a-f003ac403224', // This should be updated with actual FusionAuth ID 67ec2f55-d7ff-4e60-8a7a-f003ac403224
      adminLevel: 'GLOBAL_ADMIN',
      email: 'superadmin@gmail.com',
      firstName: 'super',
      lastName: 'admin',
      active: true,
      createdBy: null, // Super admin creates themselves
      notes: 'System Super Administrator - Created during initial setup'
    })
    .returning(['adminId', 'createdAt'])
    .executeTakeFirstOrThrow();

  console.log(`✅ Super Admin created with ID: ${superAdmin.adminId}`);

  // Create a default tenant for platform administration (optional but useful)
  const platformTenant = await db
    .insertInto('tenant')
    .values({
      name: 'Intterra Platform Administration',
      description: 'Internal tenant for platform administration and management',
      adminEmail: 'intterraplatform@yopmail.com',
      domain: 'platform.intterra.com',
      active: true,
      createdByAdmin: superAdmin.adminId,
      configurationSettings: {
        isPlatformTenant: true,
        allowExternalUsers: false,
        maxUsers: 100,
        features: ['ALL_MODULES', 'PLATFORM_ADMIN', 'TENANT_MANAGEMENT']
      }
    })
    .returning(['tenantId', 'createdAt'])
    .executeTakeFirstOrThrow();

  console.log(`✅ Platform tenant created with ID: ${platformTenant.tenantId}`);

  // Enable all core modules for the platform tenant
  const coreModules = await db
    .selectFrom('module')
    .select(['moduleId', 'moduleName'])
    .where('isCoreModule', '=', true)
    .execute();

  if (coreModules.length > 0) {
    const tenantModuleInserts = coreModules.map(module => ({
      tenantId: platformTenant.tenantId,
      moduleId: module.moduleId,
      active: true,
      enabledBy: superAdmin.adminId,
      configuration: {
        autoEnabled: true,
        enabledDuringSetup: true,
        fullAccess: true
      }
    }));

    await db
      .insertInto('tenantModule')
      .values(tenantModuleInserts)
      .execute();

    console.log(`✅ Enabled ${coreModules.length} core modules for platform tenant`);
  }

  // Get the Platform Administrator role
  const platformAdminRole = await db
    .selectFrom('role')
    .select(['roleId', 'name'])
    .where('name', '=', 'Platform Administrator')
    .where('isSystemRole', '=', true)
    .executeTakeFirst();

  if (!platformAdminRole) {
    throw new Error('Platform Administrator role not found. Please run the seeder migration first.');
  }

  // Assign Platform Administrator role to Super Admin
  await db
    .insertInto('userRoleAssignment')
    .values({
      adminId: superAdmin.adminId,
      userId: null, // This is an admin, not a regular user
      tenantId: platformTenant.tenantId,
      roleId: platformAdminRole.roleId,
      assignedBy: superAdmin.adminId, // Self-assigned
      active: true,
      expiresAt: null, // Never expires
      assignmentContext: 'INTTERRA_STAFF_ACCESS'
    })
    .execute();

  console.log(`✅ Assigned Platform Administrator role to Super Admin`);

  // Create a special Super Admin role with additional platform permissions
  const superAdminRole = await db
    .insertInto('role')
    .values({
      name: 'Super Administrator',
      description: 'Ultimate platform access with all permissions and administrative capabilities',
      roleType: 'SYSTEM_DEFAULT',
      isDefault: false,
      isSystemRole: true,
      tenantId: null, // Global role
      scope: 'GLOBAL',
      createdBy: superAdmin.adminId
    })
    .returning(['roleId'])
    .executeTakeFirstOrThrow();

  console.log(`✅ Created Super Administrator role with ID: ${superAdminRole.roleId}`);

  // Get all permissions and assign them to Super Admin role
  const allPermissions = await db
    .selectFrom('permission')
    .select(['permissionId', 'permissionKey'])
    .execute();

  if (allPermissions.length > 0) {
    const superAdminPermissions = allPermissions.map(permission => ({
      roleId: superAdminRole.roleId,
      permissionId: permission.permissionId,
      grantedBy: superAdmin.adminId,
      isModuleGranted: false,
      grantSource: 'SYSTEM_DEFAULT' as const
    }));

    await db
      .insertInto('rolePermission')
      .values(superAdminPermissions)
      .execute();

    console.log(`✅ Assigned ${allPermissions.length} permissions to Super Administrator role`);
  }

  // Assign Super Administrator role to Super Admin as well
  await db
    .insertInto('userRoleAssignment')
    .values({
      adminId: superAdmin.adminId,
      userId: null,
      tenantId: platformTenant.tenantId,
      roleId: superAdminRole.roleId,
      assignedBy: superAdmin.adminId,
      active: true,
      expiresAt: null,
      assignmentContext: 'INTTERRA_STAFF_ACCESS'
    })
    .execute();

  console.log(`✅ Assigned Super Administrator role to Super Admin`);

  //   // Create a welcome workspace for Super Admin
  //   const adminWorkspace = await db
  //     .insertInto('workspace')
  //     .values({
  //       tenantId: platformTenant.tenantId,
  //       name: 'Platform Administration',
  //       description: 'Central workspace for platform administration and management',
  //       workspaceType: 'DAILY_OPERATIONS',
  //       businessUseCase: 'Platform administration, tenant management, and system oversight',
  //       isTemporary: false,
  //       createdBy: superAdmin.adminId,
  //       active: true,
  //       workspaceSettings: {
  //         defaultWorkspace: true,
  //         adminOnly: true,
  //         enabledModules: ['ALL']
  //       },
  //       securityContext: {
  //         classificationLevel: 'INTERNAL',
  //         accessLevel: 'ADMIN_ONLY'
  //       }
  //     })
  //     .returning(['workspaceId'])
  //     .executeTakeFirstOrThrow();

  //   console.log(`✅ Created admin workspace with ID: ${adminWorkspace.workspaceId}`);

  //   // Create essential pages in the admin workspace
  //   const adminPages = [
  //     {
  //       name: 'Platform Dashboard',
  //       description: 'Overview of platform health, usage, and key metrics',
  //       pageType: 'DASHBOARD' as const,
  //       contentConfiguration: {
  //         widgets: [
  //           { type: 'tenant_count', position: 'top-left' },
  //           { type: 'active_users', position: 'top-right' },
  //           { type: 'system_health', position: 'bottom-left' },
  //           { type: 'recent_activities', position: 'bottom-right' }
  //         ]
  //       },
  //       displayOrder: 1
  //     },
  //     {
  //       name: 'Tenant Management',
  //       description: 'Manage tenant organizations and their configurations',
  //       pageType: 'OPERATIONAL' as const,
  //       contentConfiguration: {
  //         layout: 'list_view',
  //         features: ['create_tenant', 'edit_tenant', 'tenant_analytics']
  //       },
  //       displayOrder: 2
  //     },
  //     {
  //       name: 'User Administration',
  //       description: 'Global user management and administration',
  //       pageType: 'OPERATIONAL' as const,
  //       contentConfiguration: {
  //         layout: 'grid_view',
  //         features: ['user_search', 'role_assignment', 'user_analytics']
  //       },
  //       displayOrder: 3
  //     },
  //     {
  //       name: 'System Configuration',
  //       description: 'Platform-wide settings and configuration management',
  //       pageType: 'OPERATIONAL' as const,
  //       contentConfiguration: {
  //         sections: ['modules', 'permissions', 'roles', 'security_settings']
  //       },
  //       displayOrder: 4
  //     }
  //   ];

  //   for (const pageData of adminPages) {
  //     await db
  //       .insertInto('page')
  //       .values({
  //         workspaceId: adminWorkspace.workspaceId,
  //         name: pageData.name,
  //         description: pageData.description,
  //         pageType: pageData.pageType,
  //         contentConfiguration: pageData.contentConfiguration,
  //         visualizationConfig: {
  //           theme: 'admin_dark',
  //           layout: 'responsive',
  //           refreshInterval: 30
  //         },
  //         displayOrder: pageData.displayOrder,
  //         createdBy: superAdmin.adminId,
  //         active: true,
  //         pageSettings: {
  //           adminOnly: true,
  //           requiredPermissions: ['platform.admin']
  //         }
  //       })
  //       .execute();
  //   }

  //   console.log(`Created ${adminPages.length} admin pages in platform workspace`);

  // Log summary information
  console.log('\n Super Admin Setup Complete!');
  console.log('================================================');
  console.log(`Super Admin ID: ${superAdmin.adminId}`);
  console.log(`Platform Tenant ID: ${platformTenant.tenantId}`);
  //   console.log(`Admin Workspace ID: ${adminWorkspace.workspaceId}`);
  console.log(`Super Admin Role ID: ${superAdminRole.roleId}`);
  console.log('================================================');
  console.log(' Next Steps:');
  console.log('1. Update FusionAuth User ID in intterra_admin table');
  console.log('2. Configure Super Admin credentials in FusionAuth');
  console.log('3. Test Super Admin login and permissions');
  console.log('4. Create additional platform administrators as needed');
  console.log('================================================\n');

}

export async function down(db: Kysely<any>): Promise<void> {
  console.log('🔄 Rolling back Super Admin setup...');

  // Find the super admin record
  const superAdmin = await db
    .selectFrom('intterraAdmin')
    .select(['adminId'])
    .where('fusionAuthUserId', '=', '67ec2f55-d7ff-4e60-8a7a-f003ac403224')
    .executeTakeFirst();

  if (!superAdmin) {
    console.log('⚠️ Super Admin not found, nothing to rollback');
    return;
  }

  // Find the platform tenant
  const platformTenant = await db
    .selectFrom('tenant')
    .select(['tenantId'])
    .where('name', '=', 'Intterra Platform Administration')
    .executeTakeFirst();

  if (platformTenant) {
    // Delete pages (cascade will handle dependencies)
    await db
      .deleteFrom('page')
      .where('workspaceId', 'in',
        db.selectFrom('workspace')
          .select('workspaceId')
          .where('tenantId', '=', platformTenant.tenantId)
      )
      .execute();

    // Delete workspaces
    await db
      .deleteFrom('workspace')
      .where('tenantId', '=', platformTenant.tenantId)
      .execute();

    // Delete tenant module assignments
    await db
      .deleteFrom('tenantModule')
      .where('tenantId', '=', platformTenant.tenantId)
      .execute();

    // Delete user role assignments for this tenant
    await db
      .deleteFrom('userRoleAssignment')
      .where('tenantId', '=', platformTenant.tenantId)
      .execute();

    // Delete the platform tenant
    await db
      .deleteFrom('tenant')
      .where('tenantId', '=', platformTenant.tenantId)
      .execute();

    console.log('✅ Removed platform tenant and associated data');
  }

  // Delete Super Administrator role and its permissions
  const superAdminRole = await db
    .selectFrom('role')
    .select(['roleId'])
    .where('name', '=', 'Super Administrator')
    .where('isSystemRole', '=', true)
    .executeTakeFirst();

  if (superAdminRole) {
    // Delete role permissions
    await db
      .deleteFrom('rolePermission')
      .where('roleId', '=', superAdminRole.roleId)
      .execute();

    // Delete the role
    await db
      .deleteFrom('role')
      .where('roleId', '=', superAdminRole.roleId)
      .execute();

    console.log('✅ Removed Super Administrator role');
  }

  // Delete any remaining role assignments for super admin
  await db
    .deleteFrom('userRoleAssignment')
    .where('adminId', '=', superAdmin.adminId)
    .execute();

  // Delete audit record
  await db
    .deleteFrom('intterraAdmin')
    .where('fusionAuthUserId', '=', 'setup-audit-record')
    .execute();

  // Delete the super admin record (do this last)
  await db
    .deleteFrom('intterraAdmin')
    .where('adminId', '=', superAdmin.adminId)
    .execute();

  console.log('✅ Super Admin setup rolled back successfully');
}