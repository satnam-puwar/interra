import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { CamelCasePlugin } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { PgPasswordRepo } from './pg-password-repo';
import { PasswordPolicy } from '@domain/entities/password-policy';

describe('PgPasswordRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgPasswordRepo;
  let pool: Pool;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  const systemUserId = new UUID();
  const tenantId = new UUID();

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgPasswordRepo(db);
  }, 60000);

  afterAll(async () => {
    if (pgContainer !== undefined) {
      await db.destroy();
      await pgContainer.stop();
    }
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  beforeEach(async () => {
    if (!pgContainer) {
      throw new Error('pgContainer is not initialized');
    }
    await pool.query('BEGIN');
    await seedTenantAndUser();
  });

  async function seedTenantAndUser(): Promise<void> {
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Tenant One',
        contactEmail: 'tenant1@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.users')
      .values({
        id: systemUserId.attributes.value,
        authId: systemUserId.attributes.value,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        phoneNumber: '+1234567890',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
        tenantId: tenantId.attributes.value,
      })
      .execute();
  }

  async function insertPolicyRow(overrides: Partial<any> = {}): Promise<UUID> {
    const id = new UUID();
    const now = new Date();
    const values = {
      id: id.attributes.value,
      tenantId: (overrides.tenantId as string) ?? tenantId.attributes.value,
      minLength: overrides.minLength ?? 8,
      maxLength: overrides.maxLength ?? 8,
      requireUppercase: overrides.requireUppercase ?? false,
      requireLowercase: overrides.requireLowercase ?? false,
      requireNumber: overrides.requireNumber ?? false,
      requireSpecialChar: overrides.requireSpecialChar ?? false,
      enforceHistory: overrides.enforceHistory ?? false,
      historyCount: overrides.historyCount ?? undefined,
      enableMaxAge: overrides.enableMaxAge ?? false,
      maxAgeDays: overrides.maxAgeDays ?? undefined,
      enableMinAge: overrides.enableMinAge ?? false,
      minAgeDays: overrides.minAgeDays ?? undefined,
      requireChangeOnFirstLogin: overrides.requireChangeOnFirstLogin ?? false,
      createdBy: systemUserId.attributes.value,
      updatedBy: systemUserId.attributes.value,
      createdAt: now,
      updatedAt: now,
    } as const;

    await db.insertInto('identity.password_policies').values(values).execute();
    return id;
  }

  function buildAttrs(overrides: Partial<any> = {}): any {
    return {
      tenantId: tenantId.attributes.value,
      minLength: 10,
      maxLength: 14,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      history: {
        enabled: true,
        count: 5,
      },
      maxAge: {
        enabled: true,
        days: 60,
      },
      minAge: {
        enabled: true,
        days: 5,
      },
      requireChangeOnFirstLogin: false,
      ...overrides,
    };
  }

  describe('initialize and update', () => {
    it('returns null when no policy exists, then updates after seeding a policy', async () => {
      const none = await repo.getByTenantId(tenantId);
      expect(none).toBeNull();

      // Seed a default policy row
      const policyId = await insertPolicyRow({
        tenantId: tenantId.attributes.value,
        minLength: 8,
        maxLength: 8,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: undefined,
        enableMaxAge: false,
        maxAgeDays: undefined,
        enableMinAge: false,
        minAgeDays: undefined,
        requireChangeOnFirstLogin: false,
      });

      const attrs = buildAttrs();
      const updated = await repo.save(attrs, systemUserId, policyId);
      expect(updated).toBeInstanceOf(PasswordPolicy);
      expect(updated.attributes.tenantId).toBe(tenantId.attributes.value);
      expect(updated.attributes.minLength).toBe(10);

      // Validate row
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();
      expect(row).not.toBeNull();
      expect(row?.maxAgeDays).toBe(60);
    });
  });

  describe('update', () => {
    it('updates existing policy when id provided', async () => {
      const initialId = await insertPolicyRow({ tenantId: tenantId.attributes.value });
      const updated = await repo.save(
        buildAttrs({ minLength: 12, maxLength: 16, history: { enabled: false, count: undefined } }),
        systemUserId,
        initialId,
      );
      expect(updated.attributes.minLength).toBe(12);
      expect(updated.attributes.maxLength).toBe(16);
      expect(updated.attributes.history.enabled).toBe(false);
      expect(updated.attributes.history.count).toBeUndefined();
      // Verify timestamps exist and are valid
      const after = await repo.getByTenantId(tenantId);
      expect(after!.updatedAt).toBeInstanceOf(Date);
      expect(after!.createdAt).toBeInstanceOf(Date);
      expect(after!.updatedAt.getTime()).toBeGreaterThan(0);
    });

    it('throws when tenantId/id mismatch (nonexistent policy id)', async () => {
      // Create a second tenant first (required for foreign key)
      const otherTenantId = new UUID();
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Tenant Two',
          contactEmail: 'tenant2@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Create a policy for the different tenant
      const existingId = await insertPolicyRow({ tenantId: otherTenantId.attributes.value });
      // Try to save with the same ID but different tenantId - should throw mismatch error
      await expect(
        repo.save(buildAttrs({ tenantId: tenantId.attributes.value, minLength: 11 }), systemUserId, existingId),
      ).rejects.toThrow(/tenant id and policy id do not match/i);
      // keep original unchanged
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('id', '=', existingId.attributes.value)
        .executeTakeFirst();
      expect(row?.minLength).toBe(8);
    });

    it('prevents cross-tenant updates (policy exists for different tenant)', async () => {
      // Create a second tenant
      const otherTenantId = new UUID();
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Tenant Two',
          contactEmail: 'tenant2@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Insert a policy for the other tenant
      const otherTenantPolicyId = await insertPolicyRow({
        tenantId: otherTenantId.attributes.value,
        minLength: 6,
        maxLength: 10,
      });

      // Try to update the other tenant's policy using current tenant's attributes
      await expect(
        repo.save(
          buildAttrs({ minLength: 15 }), // This uses current tenantId internally
          systemUserId,
          otherTenantPolicyId, // But tries to update other tenant's policy
        ),
      ).rejects.toThrow(/do not match/i);

      // Verify the other tenant's policy remains unchanged
      const unchangedRow = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('id', '=', otherTenantPolicyId.attributes.value)
        .executeTakeFirst();
      expect(unchangedRow?.minLength).toBe(6);
      expect(unchangedRow?.maxLength).toBe(10);
    });
  });

  describe('getByTenantId', () => {
    it('returns null when none exists (no auto-initialization)', async () => {
      const result = await repo.getByTenantId(tenantId);
      expect(result).toBeNull();
    });

    it('returns policy when found', async () => {
      const initialId = await insertPolicyRow({ tenantId: tenantId.attributes.value });
      await repo.save(buildAttrs({ minLength: 9 }), systemUserId, initialId);
      const policy = await repo.getByTenantId(tenantId);
      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy?.attributes.minLength).toBe(9);
    });
  });
});
