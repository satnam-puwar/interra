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
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  const systemUserId = new UUID();
  const tenantId = new UUID();

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgPasswordRepo(db);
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

  function buildAttrs(overrides: Partial<any> = {}): any {
    return {
      tenantId: tenantId.attributes.value,
      minLength: 10,
      maxLength: 14,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      enforceHistory: true,
      historyCount: 5,
      enableMaxAge: true,
      maxAgeDays: 60,
      enableMinAge: true,
      minAgeDays: 5,
      requireChangeOnFirstLogin: false,
      ...overrides,
    };
  }

  describe('initialize and update', () => {
    it('initializes default policy on first get and updates via save', async () => {
      // First call should create a default policy for the tenant
      const initial = await repo.getByTenantId(tenantId, systemUserId);
      expect(initial).toBeInstanceOf(PasswordPolicy);
      expect(initial?.attributes.minLength).toBe(8);
      expect(initial?.attributes.maxLength).toBe(8);
      expect(initial?.attributes.enforceHistory).toBe(false);
      expect(initial?.attributes.historyCount).toBeNull();

      // Now update it with custom attributes
      const attrs = buildAttrs();
      const updated = await repo.save(attrs, systemUserId, initial!.id!);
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

  describe('save (update)', () => {
    it('updates existing policy when id provided', async () => {
      const initial = await repo.getByTenantId(tenantId, systemUserId);
      const updated = await repo.save(
        buildAttrs({ minLength: 12, maxLength: 16, enforceHistory: false, historyCount: null }),
        systemUserId,
        initial!.id!,
      );
      expect(updated.attributes.minLength).toBe(12);
      expect(updated.attributes.maxLength).toBe(16);
      expect(updated.attributes.enforceHistory).toBe(false);
      expect(updated.attributes.historyCount).toBeNull();
      // Ensure updatedAt changed
      expect(updated.updatedAt.getTime()).toBeGreaterThan(initial!.updatedAt.getTime());
    });

    it('throws when tenantId/id mismatch (different existing policy)', async () => {
      const existing = await repo.getByTenantId(tenantId, systemUserId);
      const otherId = new UUID();
      await expect(repo.save(buildAttrs({ minLength: 11 }), systemUserId, otherId)).rejects.toThrow(
        /do not match/i,
      );
      // keep original unchanged
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('id', '=', existing!.id?.attributes.value as string)
        .executeTakeFirst();
      expect(row?.minLength).toBe(8);
    });
  });

  describe('getByTenantId', () => {
    it('returns default policy when none exists (and initializes it)', async () => {
      const result = await repo.getByTenantId(tenantId, systemUserId);
      expect(result).toBeInstanceOf(PasswordPolicy);
      expect(result?.attributes.minLength).toBe(8);
      expect(result?.attributes.maxLength).toBe(8);
      expect(result?.attributes.enforceHistory).toBe(false);
      expect(result?.attributes.historyCount).toBeNull();
    });

    it('returns policy when found', async () => {
      const initial = await repo.getByTenantId(tenantId, systemUserId);
      await repo.save(buildAttrs({ minLength: 9 }), systemUserId, initial!.id!);
      const policy = await repo.getByTenantId(tenantId, systemUserId);
      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy?.attributes.minLength).toBe(9);
    });
  });
});
