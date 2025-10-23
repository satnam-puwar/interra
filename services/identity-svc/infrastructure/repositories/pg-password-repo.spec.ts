import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { CamelCasePlugin } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { PgPasswordRepo } from './pg-password-repo';
import { PasswordPolicy } from '@domain/entities/password-policy';
import { BadValueError } from '@intterra/errors';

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
    if (pgContainer !== undefined) {
      await pgContainer.stop();
    }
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

  describe('save (create)', () => {
    it('creates new password policy and returns entity', async () => {
      const attrs = buildAttrs();
      const policy = await repo.save(attrs, systemUserId);
      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy.attributes.tenantId).toBe(tenantId.attributes.value);
      expect(policy.attributes.minLength).toBe(10);
      // Validate row
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();
      expect(row).not.toBeNull();
      expect(row?.maxAgeDays).toBe(60);
    });

    it('throws BadValueError on duplicate tenant policy', async () => {
      const attrs = buildAttrs();
      await repo.save(attrs, systemUserId);
      await expect(repo.save(attrs, systemUserId)).rejects.toBeInstanceOf(BadValueError);
    });
  });

  describe('save (update)', () => {
    it('updates existing policy when id provided', async () => {
      const original = await repo.save(buildAttrs({ maxAgeDays: 30 }), systemUserId);
      const updated = await repo.save(
        buildAttrs({ minLength: 12, maxLength: 16, enforceHistory: false, historyCount: null }),
        systemUserId,
        original.id,
      );
      expect(updated.attributes.minLength).toBe(12);
      expect(updated.attributes.maxLength).toBe(16);
      expect(updated.attributes.enforceHistory).toBe(false);
      expect(updated.attributes.historyCount).toBeNull();
      // Ensure updatedAt changed
      expect(updated.updatedAt.getTime()).toBeGreaterThan(original.updatedAt.getTime());
    });

    it('throws when tenantId/id mismatch (different existing policy)', async () => {
      const existing = await repo.save(buildAttrs(), systemUserId);
      const otherId = new UUID();
      await expect(repo.save(buildAttrs({ minLength: 11 }), systemUserId, otherId)).rejects.toThrow(
        /do not match/i,
      );
      // keep original unchanged
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('id', '=', existing.id?.attributes.value as string)
        .executeTakeFirst();
      expect(row?.minLength).toBe(10);
    });

    it('throws when updating non-existent id', async () => {
      const nonExistentId = new UUID();
      await expect(
        repo.save(buildAttrs({ minLength: 15 }), systemUserId, nonExistentId),
      ).rejects.toThrow(/could not be updated/i);
    });
  });

  describe('getByTenantId', () => {
    it('returns null when no policy exists', async () => {
      const result = await repo.getByTenantId(tenantId);
      expect(result).toBeNull();
    });

    it('returns policy when found', async () => {
      await repo.save(buildAttrs({ minLength: 9 }), systemUserId);
      const policy = await repo.getByTenantId(tenantId);
      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy?.attributes.minLength).toBe(9);
    });
  });
});
