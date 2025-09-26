import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PermissionRepository } from './permission-repo';

describe('PermissionRepository', async () => {
  let db: Kysely<any>;
  let repo: PermissionRepository;

  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

  const systemUserId = new UUID();
  const tenantId = new UUID();
  const roleId = new UUID();
  const moduleId = new UUID();
  const permission1Id = new UUID();
  const permission2Id = new UUID();

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PermissionRepository(db);

    // Set up required test data - tenant, modules, permissions, roles, role_permission
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Test Module',
        description: 'A module for testing',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.permissions')
      .values({
        id: permission1Id.attributes.value,
        key: 'perm-1',
        name: 'Permission 1',
        moduleId: moduleId.attributes.value,
        description: 'Permission for testing #1',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.permissions')
      .values({
        id: permission2Id.attributes.value,
        key: 'perm-2',
        name: 'Permission 2',
        moduleId: moduleId.attributes.value,
        description: 'Permission for testing #2',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.roles')
      .values({
        id: roleId.attributes.value,
        name: 'Test Role',
        description: 'A role for testing',
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.role_permissions')
      .values({
        roleId: roleId.attributes.value,
        permissionId: permission1Id.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.role_permissions')
      .values({
        roleId: roleId.attributes.value,
        permissionId: permission2Id.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();
  });

  it('returns permissions for role', async (): Promise<void> => {
    const result = await repo.getPermissionsByRoleId(roleId);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe(permission1Id.attributes.value);
    expect(result[0].name).toBe('Permission 1');
    expect(result[1].id).toBe(permission2Id.attributes.value);
    expect(result[1].name).toBe('Permission 2');
  });
});
