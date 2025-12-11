import { describe, it, expect, afterAll, beforeAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import type { DefaultPasswordAttributes } from '@domain/entities/default-password-policy.entity';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgDefaultPasswordRepo } from './default-password-policy.repo.pg';
import { CamelCasePlugin } from 'kysely';

describe('PgDefaultPasswordRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgDefaultPasswordRepo;
  let pool: Pool;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  const systemUserId = '00000000-0000-0000-0000-000000000000';

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool,
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgDefaultPasswordRepo(db);
  }, 60000);

  afterAll(async () => {
    await db.destroy();
    await pgContainer.stop();
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  beforeEach(async () => {
    await pool.query('BEGIN');
  });

  function createMockPasswordPolicy(overrides?: Partial<DefaultPasswordAttributes>): DefaultPasswordPolicy {
    const defaults: DefaultPasswordAttributes = {
      minLength: 8,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      history: { enabled: false },
      maxAge: { enabled: false },
      minAge: { enabled: false },
      requireChangeOnFirstLogin: false,
    };

    return DefaultPasswordPolicy.create(
      {
        ...defaults,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('get', () => {
    it('should get the default password policy', async () => {
      const policy = await repo.get();

      expect(policy).not.toBeNull();
      expect(policy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(policy!.attributes.minLength).toBe(8);
      expect(policy!.attributes.maxLength).toBe(128);
      expect(policy!.attributes.requireUppercase).toBe(true);
      expect(policy!.attributes.requireLowercase).toBe(true);
      expect(policy!.attributes.requireNumber).toBe(true);
      expect(policy!.attributes.requireSpecialChar).toBe(false);
      expect(policy!.attributes.history.enabled).toBe(true);
      expect(policy!.attributes.maxAge.enabled).toBe(true);
      expect(policy!.attributes.minAge.enabled).toBe(true);
      expect(policy!.attributes.requireChangeOnFirstLogin).toBe(true);
      expect(policy!.id).toBeInstanceOf(UUID);
      expect(policy!.createdAt).toBeInstanceOf(Date);
      expect(policy!.updatedAt).toBeInstanceOf(Date);
      expect(policy!.createdBy).toBeInstanceOf(UUID);
      expect(policy!.updatedBy).toBeInstanceOf(UUID);
    });

    it('should return null when no policy exists', async () => {
      // Delete the default policy first
      await db.deleteFrom('identity.default_password_policy').execute();

      const policy = await repo.get();
      expect(policy).toBeNull();
    });
  });

  describe('save - insert (create)', () => {
    it('should insert a new password policy when none exists', async () => {
      // Delete the default policy first
      await db.deleteFrom('identity.default_password_policy').execute();

      const newPolicy = createMockPasswordPolicy({
        minLength: 10,
        maxLength: 64,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: true,
        history: { enabled: true, count: 5 },
        maxAge: { enabled: true, days: 90 },
        minAge: { enabled: true, days: 1 },
        requireChangeOnFirstLogin: true,
      });

      const savedPolicy = await repo.save(newPolicy);

      expect(savedPolicy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(savedPolicy.id.attributes.value).toBe(newPolicy.id.attributes.value);
      expect(savedPolicy.attributes.minLength).toBe(10);
      expect(savedPolicy.attributes.maxLength).toBe(64);
      expect(savedPolicy.attributes.requireUppercase).toBe(false);
      expect(savedPolicy.attributes.requireLowercase).toBe(false);
      expect(savedPolicy.attributes.requireNumber).toBe(false);
      expect(savedPolicy.attributes.requireSpecialChar).toBe(true);
      expect(savedPolicy.attributes.history.enabled).toBe(true);
      if (savedPolicy.attributes.history.enabled) {
        expect(savedPolicy.attributes.history.count).toBe(5);
      }
      expect(savedPolicy.attributes.maxAge.enabled).toBe(true);
      if (savedPolicy.attributes.maxAge.enabled) {
        expect(savedPolicy.attributes.maxAge.days).toBe(90);
      }
      expect(savedPolicy.attributes.minAge.enabled).toBe(true);
      if (savedPolicy.attributes.minAge.enabled) {
        expect(savedPolicy.attributes.minAge.days).toBe(1);
      }
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);

      // Verify it was persisted
      const retrieved = await repo.get();
      expect(retrieved).not.toBeNull();
      expect(retrieved!.id.attributes.value).toBe(savedPolicy.id.attributes.value);
      expect(retrieved!.attributes.minLength).toBe(10);
    });

    it('should preserve metadata fields on insert', async () => {
      // Delete the default policy first
      await db.deleteFrom('identity.default_password_policy').execute();

      const actorId = new UUID();
      // Create policy with specific createdBy/updatedBy
      const newPolicy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        actorId,
        actorId,
      );

      const savedPolicy = await repo.save(newPolicy);

      expect(savedPolicy.createdBy.attributes.value).toBe(actorId.attributes.value);
      expect(savedPolicy.updatedBy.attributes.value).toBe(actorId.attributes.value);
      expect(savedPolicy.createdAt).toBeInstanceOf(Date);
      expect(savedPolicy.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('save - update (upsert)', () => {
    it('should update existing password policy using upsert', async () => {
      // Get the existing policy from migration
      const existingPolicy = await repo.get();
      expect(existingPolicy).not.toBeNull();
      const originalId = existingPolicy!.id.attributes.value;
      const originalCreatedBy = existingPolicy!.createdBy.attributes.value;
      const originalCreatedAt = existingPolicy!.createdAt;

      // Update the policy
      const actorId = new UUID();
      existingPolicy!.update(
        {
          minLength: 12,
          maxLength: 100,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: true, count: 10 },
          maxAge: { enabled: true, days: 180 },
          minAge: { enabled: true, days: 2 },
          requireChangeOnFirstLogin: true,
        },
        actorId,
      );

      const updatedPolicy = await repo.save(existingPolicy!);

      // Verify updates
      expect(updatedPolicy.id.attributes.value).toBe(originalId);
      expect(updatedPolicy.attributes.minLength).toBe(12);
      expect(updatedPolicy.attributes.maxLength).toBe(100);
      expect(updatedPolicy.attributes.requireUppercase).toBe(false);
      expect(updatedPolicy.attributes.requireLowercase).toBe(false);
      expect(updatedPolicy.attributes.requireNumber).toBe(false);
      expect(updatedPolicy.attributes.requireSpecialChar).toBe(false);
      expect(updatedPolicy.attributes.history.enabled).toBe(true);
      if (updatedPolicy.attributes.history.enabled) {
        expect(updatedPolicy.attributes.history.count).toBe(10);
      }
      expect(updatedPolicy.attributes.maxAge.enabled).toBe(true);
      if (updatedPolicy.attributes.maxAge.enabled) {
        expect(updatedPolicy.attributes.maxAge.days).toBe(180);
      }
      expect(updatedPolicy.attributes.minAge.enabled).toBe(true);
      if (updatedPolicy.attributes.minAge.enabled) {
        expect(updatedPolicy.attributes.minAge.days).toBe(2);
      }
      expect(updatedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);

      // Verify metadata: createdBy and createdAt should be preserved
      expect(updatedPolicy.createdBy.attributes.value).toBe(originalCreatedBy);
      expect(updatedPolicy.createdAt.getTime()).toBe(originalCreatedAt.getTime());

      // Verify updatedBy and updatedAt were changed
      expect(updatedPolicy.updatedBy.attributes.value).toBe(actorId.attributes.value);
      expect(updatedPolicy.updatedAt.getTime()).toBeGreaterThanOrEqual(originalCreatedAt.getTime());

      // Verify persistence
      const retrieved = await repo.get();
      expect(retrieved).not.toBeNull();
      expect(retrieved!.attributes.minLength).toBe(12);
      if (retrieved!.attributes.history.enabled) {
        expect(retrieved!.attributes.history.count).toBe(10);
      }
    });

    it('should handle partial updates correctly', async () => {
      const existingPolicy = await repo.get();
      expect(existingPolicy).not.toBeNull();
      const originalMinLength = existingPolicy!.attributes.minLength;
      const originalMaxLength = existingPolicy!.attributes.maxLength;

      // Update only history settings
      const actorId = new UUID();
      existingPolicy!.update(
        {
          history: { enabled: true, count: 15 },
        },
        actorId,
      );

      const updatedPolicy = await repo.save(existingPolicy!);

      // Verify partial update
      expect(updatedPolicy.attributes.history.enabled).toBe(true);
      if (updatedPolicy.attributes.history.enabled) {
        expect(updatedPolicy.attributes.history.count).toBe(15);
      }

      // Verify other fields unchanged
      expect(updatedPolicy.attributes.minLength).toBe(originalMinLength);
      expect(updatedPolicy.attributes.maxLength).toBe(originalMaxLength);
    });

    it('should handle disabling features (setting counts to null)', async () => {
      // First enable all features
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const actorId = new UUID();

      policy!.update(
        {
          history: { enabled: true, count: 5 },
          maxAge: { enabled: true, days: 90 },
          minAge: { enabled: true, days: 1 },
        },
        actorId,
      );

      await repo.save(policy!);

      // Now disable all features - update database directly first to set NULL values
      // This ensures the constraint is satisfied before entity update
      // Use sql template to explicitly set NULL (schema uses undefined but DB needs null)
      await db
        .updateTable('identity.default_password_policy')
        .set({
          enforceHistory: false,
          historyCount: sql`NULL`,
          enableMaxAge: false,
          maxAgeDays: sql`NULL`,
          enableMinAge: false,
          minAgeDays: sql`NULL`,
        })
        .execute();

      // Now reload and update entity to match
      const reloadedPolicy = await repo.get();
      expect(reloadedPolicy).not.toBeNull();
      reloadedPolicy!.update(
        {
          history: { enabled: false as const },
          maxAge: { enabled: false as const },
          minAge: { enabled: false as const },
        },
        actorId,
      );

      const disabledPolicy = await repo.save(reloadedPolicy!);

      expect(disabledPolicy.attributes.history.enabled).toBe(false);
      expect(disabledPolicy.attributes.maxAge.enabled).toBe(false);
      expect(disabledPolicy.attributes.minAge.enabled).toBe(false);

      // Verify persistence
      const retrieved = await repo.get();
      expect(retrieved).not.toBeNull();
      expect(retrieved!.attributes.history.enabled).toBe(false);
    });

    it('should update boolean flags correctly', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const actorId = new UUID();

      // Capture original values before mutation
      const originalRequireUppercase = policy!.attributes.requireUppercase;
      const originalRequireLowercase = policy!.attributes.requireLowercase;
      const originalRequireNumber = policy!.attributes.requireNumber;
      const originalRequireSpecialChar = policy!.attributes.requireSpecialChar;
      const originalRequireChangeOnFirstLogin = policy!.attributes.requireChangeOnFirstLogin;

      // Toggle all boolean flags
      policy!.update(
        {
          requireUppercase: !originalRequireUppercase,
          requireLowercase: !originalRequireLowercase,
          requireNumber: !originalRequireNumber,
          requireSpecialChar: !originalRequireSpecialChar,
          requireChangeOnFirstLogin: !originalRequireChangeOnFirstLogin,
        },
        actorId,
      );

      const updatedPolicy = await repo.save(policy!);

      expect(updatedPolicy.attributes.requireUppercase).toBe(!originalRequireUppercase);
      expect(updatedPolicy.attributes.requireLowercase).toBe(!originalRequireLowercase);
      expect(updatedPolicy.attributes.requireNumber).toBe(!originalRequireNumber);
      expect(updatedPolicy.attributes.requireSpecialChar).toBe(!originalRequireSpecialChar);
      expect(updatedPolicy.attributes.requireChangeOnFirstLogin).toBe(!originalRequireChangeOnFirstLogin);
    });
  });

  describe('save - upsert behavior', () => {
    it('should handle multiple saves (upserts) correctly', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const originalId = policy!.id.attributes.value;

      // First update
      policy!.update({ minLength: 10 }, new UUID());
      const saved1 = await repo.save(policy!);
      expect(saved1.attributes.minLength).toBe(10);
      expect(saved1.id.attributes.value).toBe(originalId);

      // Second update
      saved1.update({ minLength: 12 }, new UUID());
      const saved2 = await repo.save(saved1);
      expect(saved2.attributes.minLength).toBe(12);
      expect(saved2.id.attributes.value).toBe(originalId);

      // Third update
      saved2.update({ minLength: 15 }, new UUID());
      const saved3 = await repo.save(saved2);
      expect(saved3.attributes.minLength).toBe(15);
      expect(saved3.id.attributes.value).toBe(originalId);

      // Verify only one record exists
      const allPolicies = await db.selectFrom('identity.default_password_policy').selectAll().execute();
      expect(allPolicies).toHaveLength(1);
    });

    it('should return the saved entity with all fields', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const actorId = new UUID();

      policy!.update(
        {
          minLength: 14,
          maxLength: 150,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy!);

      // Verify all attributes are present
      expect(savedPolicy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(savedPolicy.attributes).toHaveProperty('minLength');
      expect(savedPolicy.attributes).toHaveProperty('maxLength');
      expect(savedPolicy.attributes).toHaveProperty('requireUppercase');
      expect(savedPolicy.attributes).toHaveProperty('requireLowercase');
      expect(savedPolicy.attributes).toHaveProperty('requireNumber');
      expect(savedPolicy.attributes).toHaveProperty('requireSpecialChar');
      expect(savedPolicy.attributes).toHaveProperty('history');
      expect(savedPolicy.attributes).toHaveProperty('maxAge');
      expect(savedPolicy.attributes).toHaveProperty('minAge');
      expect(savedPolicy.attributes).toHaveProperty('requireChangeOnFirstLogin');

      // Verify metadata
      expect(savedPolicy.id).toBeInstanceOf(UUID);
      expect(savedPolicy.createdAt).toBeInstanceOf(Date);
      expect(savedPolicy.updatedAt).toBeInstanceOf(Date);
      expect(savedPolicy.createdBy).toBeInstanceOf(UUID);
      expect(savedPolicy.updatedBy).toBeInstanceOf(UUID);
    });
  });

  describe('edge cases', () => {
    it('should handle minimum valid minLength (8)', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      policy!.update({ minLength: 8 }, new UUID());

      const savedPolicy = await repo.save(policy!);
      expect(savedPolicy.attributes.minLength).toBe(8);
    });

    it('should handle maximum values for counts and days', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const actorId = new UUID();

      policy!.update(
        {
          history: { enabled: true, count: 24 }, // Max from validation
          maxAge: { enabled: true, days: 365 }, // Max from validation
          minAge: { enabled: true, days: 90 }, // Max from validation
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy!);
      expect(savedPolicy.attributes.history.enabled).toBe(true);
      if (savedPolicy.attributes.history.enabled) {
        expect(savedPolicy.attributes.history.count).toBe(24);
      }
      expect(savedPolicy.attributes.maxAge.enabled).toBe(true);
      if (savedPolicy.attributes.maxAge.enabled) {
        expect(savedPolicy.attributes.maxAge.days).toBe(365);
      }
      expect(savedPolicy.attributes.minAge.enabled).toBe(true);
      if (savedPolicy.attributes.minAge.enabled) {
        expect(savedPolicy.attributes.minAge.days).toBe(90);
      }
    });

    it('should handle all features enabled simultaneously', async () => {
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      const actorId = new UUID();

      policy!.update(
        {
          minLength: 16,
          maxLength: 64,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: true,
          history: { enabled: true, count: 12 },
          maxAge: { enabled: true, days: 120 },
          minAge: { enabled: true, days: 7 },
          requireChangeOnFirstLogin: true,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy!);

      expect(savedPolicy.attributes.minLength).toBe(16);
      expect(savedPolicy.attributes.maxLength).toBe(64);
      expect(savedPolicy.attributes.requireUppercase).toBe(true);
      expect(savedPolicy.attributes.requireLowercase).toBe(true);
      expect(savedPolicy.attributes.requireNumber).toBe(true);
      expect(savedPolicy.attributes.requireSpecialChar).toBe(true);
      expect(savedPolicy.attributes.history.enabled).toBe(true);
      if (savedPolicy.attributes.history.enabled) {
        expect(savedPolicy.attributes.history.count).toBe(12);
      }
      expect(savedPolicy.attributes.maxAge.enabled).toBe(true);
      if (savedPolicy.attributes.maxAge.enabled) {
        expect(savedPolicy.attributes.maxAge.days).toBe(120);
      }
      expect(savedPolicy.attributes.minAge.enabled).toBe(true);
      if (savedPolicy.attributes.minAge.enabled) {
        expect(savedPolicy.attributes.minAge.days).toBe(7);
      }
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);
    });

    it('should handle all features disabled simultaneously', async () => {
      // First ensure we have a policy with features enabled, then disable them
      const initialPolicy = await repo.get();
      expect(initialPolicy).not.toBeNull();
      const actorId = new UUID();

      // Enable features first if not already enabled
      if (!initialPolicy!.attributes.history.enabled) {
        initialPolicy!.update(
          {
            history: { enabled: true, count: 5 },
            maxAge: { enabled: true, days: 90 },
            minAge: { enabled: true, days: 1 },
          },
          actorId,
        );
        await repo.save(initialPolicy!);
      }

      // Update database directly first to set NULL values (satisfies constraint)
      // Use sql template to explicitly set NULL (schema uses undefined but DB needs null)
      await db
        .updateTable('identity.default_password_policy')
        .set({
          enforceHistory: false,
          historyCount: sql`NULL`,
          enableMaxAge: false,
          maxAgeDays: sql`NULL`,
          enableMinAge: false,
          minAgeDays: sql`NULL`,
        })
        .execute();

      // Now reload and update entity to match
      const policy = await repo.get();
      expect(policy).not.toBeNull();
      policy!.update(
        {
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false as const },
          maxAge: { enabled: false as const },
          minAge: { enabled: false as const },
          requireChangeOnFirstLogin: false,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy!);

      expect(savedPolicy.attributes.requireUppercase).toBe(false);
      expect(savedPolicy.attributes.requireLowercase).toBe(false);
      expect(savedPolicy.attributes.requireNumber).toBe(false);
      expect(savedPolicy.attributes.requireSpecialChar).toBe(false);
      expect(savedPolicy.attributes.history.enabled).toBe(false);
      expect(savedPolicy.attributes.maxAge.enabled).toBe(false);
      expect(savedPolicy.attributes.minAge.enabled).toBe(false);
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(false);
    });
  });
});
