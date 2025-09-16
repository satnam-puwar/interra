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

  const systemUserId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d480');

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

    // Seed tenant and user
    await db
      .insertInto('identity.tenants')
      .values({
        id: testTenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'test@example.com',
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
        tenantId: testTenantId.attributes.value,
      })
      .execute();
  });

  describe('save', () => {
    it('inserts a new password policy and returns entity', async () => {
      const attrs = {
        tenantId: testTenantId.attributes.value,
        minLength: 8,
        maxLength: 12,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: false,
        enforceHistory: true,
        historyCount: 3,
        enableMaxAge: true,
        maxAgeDays: 90,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      const policy = await repo.save(attrs, systemUserId);

      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy.attributes.tenantId).toBe(testTenantId.attributes.value);
      expect(policy.attributes.minLength).toBe(8);
      expect(policy.attributes.maxLength).toBe(12);
      expect(policy.createdBy.attributes.value).toBe(systemUserId.attributes.value);
      expect(policy.updatedBy.attributes.value).toBe(systemUserId.attributes.value);

      // Verify persisted row
      const row = await db
        .selectFrom('identity.password_policies')
        .selectAll()
        .where('tenantId', '=', testTenantId.attributes.value)
        .executeTakeFirst();
      expect(row).not.toBeNull();
      expect(row?.minLength).toBe(8);
    });

    it('enforces unique per-tenant and throws BadValueError on duplicate', async () => {
      const attrs = {
        tenantId: testTenantId.attributes.value,
        minLength: 10,
        maxLength: 10,
        requireUppercase: false,
        requireLowercase: true,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await repo.save(attrs, systemUserId);
      await expect(repo.save(attrs, systemUserId)).rejects.toBeInstanceOf(BadValueError);
    });
  });

  describe('getByTenantId', () => {
    it('returns null when no policy exists', async () => {
      const policy = await repo.getByTenantId(testTenantId);
      expect(policy).toBeNull();
    });

    it('returns a PasswordPolicy when found', async () => {
      // Insert a row directly to simulate existing policy
      await db
        .insertInto('identity.password_policies')
        .values({
          tenantId: testTenantId.attributes.value,
          minLength: 12,
          maxLength: 16,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: true,
          enforceHistory: true,
          historyCount: 5,
          enableMaxAge: true,
          maxAgeDays: 60,
          enableMinAge: true,
          minAgeDays: 2,
          requireChangeOnFirstLogin: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();

      const policy = await repo.getByTenantId(testTenantId);
      expect(policy).toBeInstanceOf(PasswordPolicy);
      expect(policy?.attributes.minLength).toBe(12);
      expect(policy?.attributes.maxLength).toBe(16);
      expect(policy?.attributes.requireSpecialChar).toBe(true);
    });
  });
});
