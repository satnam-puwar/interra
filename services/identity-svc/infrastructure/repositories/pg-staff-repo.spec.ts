import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgStaffRepo } from './pg-staff-repo';
import { CamelCasePlugin } from 'kysely';

/**
 * This spec validates inserting staff-tenant links via PgStaffRepo.saveStaffTenant.
 * It seeds a system tenant and system user, then inserts a row into identity.staff_tenants
 * and verifies the record exists with expected values.
 */
describe('PgStaffRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let staffRepo: PgStaffRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;
  const systemId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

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
    staffRepo = new PgStaffRepo(db);

    // Seed a tenant referenced by the user
    await db
      .insertInto('identity.tenants')
      .values({
        id: systemId,
        name: 'System Tenant',
        contactEmail: 'system@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        isPublic: false,
        createdBy: systemId,
        updatedBy: systemId,
      })
      .execute();

    // Seed a system user referencing the tenant
    await db
      .insertInto('identity.users')
      .values({
        id: systemId,
        authId: systemId,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        phoneNumber: '+1234567890',
        isActive: true,
        createdBy: systemId,
        updatedBy: systemId,
        tenantId: systemId,
      })
      .execute();
  });

  it('should insert a staff-tenant row for the user and tenant', async () => {
    const userId = new UUID(systemId);
    const tenantId = new UUID(systemId);
    const actorId = new UUID(systemId);

    await expect(
      staffRepo.saveStaffTenant({
        userId,
        tenantId,
        isActive: true,
        createdBy: actorId,
        updatedBy: actorId,
      }),
    ).resolves.not.toThrow();

    // Verify row exists in identity.staff_tenants
    const row = await db
      .selectFrom('identity.staff_tenants')
      .selectAll()
      .where('userId', '=', userId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    expect(row).toBeDefined();
    expect(row?.userId).toBe(userId.attributes.value);
    expect(row?.tenantId).toBe(tenantId.attributes.value);
    expect(row?.isActive).toBe(true);
    expect(row?.createdBy).toBe(actorId.attributes.value);
    expect(row?.updatedBy).toBe(actorId.attributes.value);

    // createdAt/updatedAt should be recent; just assert they exist and are Dates
    // Some drivers return string dates; use a generic not-null check
    expect(row?.createdAt).toBeDefined();
    expect(row?.updatedAt).toBeDefined();
  });
});
