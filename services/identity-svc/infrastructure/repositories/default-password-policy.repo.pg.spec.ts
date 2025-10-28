import { describe, it, expect, afterAll, beforeAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import type { DefaultPasswordAttributes } from '@domain/entities/default-password-policy.entity';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgDefaultPasswordRepo } from './default-password-policy.repo.pg';
import { CamelCasePlugin } from 'kysely';
import { NotFoundError } from '@intterra/errors';

describe('PgDefaultPasswordRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgDefaultPasswordRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  const systemUserId = '00000000-0000-0000-0000-000000000000';

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
  });

  afterAll(async () => {
    await snapshot.pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await snapshot.pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgDefaultPasswordRepo(db);
  });

  function createMockPasswordPolicy(
    overrides?: Partial<DefaultPasswordAttributes>,
  ): DefaultPasswordPolicy {
    return DefaultPasswordPolicy.create(
      {
        minLength: 8,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('get', () => {
    it('should get the default password policy', async () => {
      const policy = await repo.get();

      expect(policy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(policy.attributes.minLength).toBe(8);
      expect(policy.attributes.maxLength).toBe(128);
      expect(policy.attributes.requireUppercase).toBe(true);
      expect(policy.attributes.requireLowercase).toBe(true);
      expect(policy.attributes.requireNumber).toBe(true);
      expect(policy.attributes.requireSpecialChar).toBe(true);
      expect(policy.attributes.enforceHistory).toBe(false);
      expect(policy.attributes.historyCount).toBeNull();
      expect(policy.attributes.enableMaxAge).toBe(false);
      expect(policy.attributes.maxAgeDays).toBeNull();
      expect(policy.attributes.enableMinAge).toBe(false);
      expect(policy.attributes.minAgeDays).toBeNull();
      expect(policy.attributes.requireChangeOnFirstLogin).toBe(false);
      expect(policy.id).toBeInstanceOf(UUID);
      expect(policy.createdAt).toBeInstanceOf(Date);
      expect(policy.updatedAt).toBeInstanceOf(Date);
      expect(policy.createdBy).toBeInstanceOf(UUID);
      expect(policy.updatedBy).toBeInstanceOf(UUID);
    });

    it('should throw NotFoundError when no policy exists', async () => {
      // Delete the default policy first
      await db.deleteFrom('identity.default_password_policy').execute();

      await expect(repo.get()).rejects.toThrow(NotFoundError);
      await expect(repo.get()).rejects.toThrow('Default password policy not found');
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
        enforceHistory: true,
        historyCount: 5,
        enableMaxAge: true,
        maxAgeDays: 90,
        enableMinAge: true,
        minAgeDays: 1,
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
      expect(savedPolicy.attributes.enforceHistory).toBe(true);
      expect(savedPolicy.attributes.historyCount).toBe(5);
      expect(savedPolicy.attributes.enableMaxAge).toBe(true);
      expect(savedPolicy.attributes.maxAgeDays).toBe(90);
      expect(savedPolicy.attributes.enableMinAge).toBe(true);
      expect(savedPolicy.attributes.minAgeDays).toBe(1);
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);

      // Verify it was persisted
      const retrieved = await repo.get();
      expect(retrieved.id.attributes.value).toBe(savedPolicy.id.attributes.value);
      expect(retrieved.attributes.minLength).toBe(10);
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
          enforceHistory: false,
          historyCount: null,
          enableMaxAge: false,
          maxAgeDays: null,
          enableMinAge: false,
          minAgeDays: null,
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
      const originalId = existingPolicy.id.attributes.value;
      const originalCreatedBy = existingPolicy.createdBy.attributes.value;
      const originalCreatedAt = existingPolicy.createdAt;

      // Update the policy
      const actorId = new UUID();
      existingPolicy.update(
        {
          minLength: 12,
          maxLength: 100,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          enforceHistory: true,
          historyCount: 10,
          enableMaxAge: true,
          maxAgeDays: 180,
          enableMinAge: true,
          minAgeDays: 2,
          requireChangeOnFirstLogin: true,
        },
        actorId,
      );

      const updatedPolicy = await repo.save(existingPolicy);

      // Verify updates
      expect(updatedPolicy.id.attributes.value).toBe(originalId);
      expect(updatedPolicy.attributes.minLength).toBe(12);
      expect(updatedPolicy.attributes.maxLength).toBe(100);
      expect(updatedPolicy.attributes.requireUppercase).toBe(false);
      expect(updatedPolicy.attributes.requireLowercase).toBe(false);
      expect(updatedPolicy.attributes.requireNumber).toBe(false);
      expect(updatedPolicy.attributes.requireSpecialChar).toBe(false);
      expect(updatedPolicy.attributes.enforceHistory).toBe(true);
      expect(updatedPolicy.attributes.historyCount).toBe(10);
      expect(updatedPolicy.attributes.enableMaxAge).toBe(true);
      expect(updatedPolicy.attributes.maxAgeDays).toBe(180);
      expect(updatedPolicy.attributes.enableMinAge).toBe(true);
      expect(updatedPolicy.attributes.minAgeDays).toBe(2);
      expect(updatedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);

      // Verify metadata: createdBy and createdAt should be preserved
      expect(updatedPolicy.createdBy.attributes.value).toBe(originalCreatedBy);
      expect(updatedPolicy.createdAt.getTime()).toBe(originalCreatedAt.getTime());

      // Verify updatedBy and updatedAt were changed
      expect(updatedPolicy.updatedBy.attributes.value).toBe(actorId.attributes.value);
      expect(updatedPolicy.updatedAt.getTime()).toBeGreaterThanOrEqual(originalCreatedAt.getTime());

      // Verify persistence
      const retrieved = await repo.get();
      expect(retrieved.attributes.minLength).toBe(12);
      expect(retrieved.attributes.historyCount).toBe(10);
    });

    it('should handle partial updates correctly', async () => {
      const existingPolicy = await repo.get();
      const originalMinLength = existingPolicy.attributes.minLength;
      const originalMaxLength = existingPolicy.attributes.maxLength;

      // Update only history settings
      const actorId = new UUID();
      existingPolicy.update(
        {
          enforceHistory: true,
          historyCount: 15,
        },
        actorId,
      );

      const updatedPolicy = await repo.save(existingPolicy);

      // Verify partial update
      expect(updatedPolicy.attributes.enforceHistory).toBe(true);
      expect(updatedPolicy.attributes.historyCount).toBe(15);

      // Verify other fields unchanged
      expect(updatedPolicy.attributes.minLength).toBe(originalMinLength);
      expect(updatedPolicy.attributes.maxLength).toBe(originalMaxLength);
    });

    it('should handle disabling features (setting counts to null)', async () => {
      // First enable all features
      const policy = await repo.get();
      const actorId = new UUID();

      policy.update(
        {
          enforceHistory: true,
          historyCount: 5,
          enableMaxAge: true,
          maxAgeDays: 90,
          enableMinAge: true,
          minAgeDays: 1,
        },
        actorId,
      );

      await repo.save(policy);

      // Now disable all features
      policy.update(
        {
          enforceHistory: false,
          historyCount: null,
          enableMaxAge: false,
          maxAgeDays: null,
          enableMinAge: false,
          minAgeDays: null,
        },
        actorId,
      );

      const disabledPolicy = await repo.save(policy);

      expect(disabledPolicy.attributes.enforceHistory).toBe(false);
      expect(disabledPolicy.attributes.historyCount).toBeNull();
      expect(disabledPolicy.attributes.enableMaxAge).toBe(false);
      expect(disabledPolicy.attributes.maxAgeDays).toBeNull();
      expect(disabledPolicy.attributes.enableMinAge).toBe(false);
      expect(disabledPolicy.attributes.minAgeDays).toBeNull();

      // Verify persistence
      const retrieved = await repo.get();
      expect(retrieved.attributes.enforceHistory).toBe(false);
      expect(retrieved.attributes.historyCount).toBeNull();
    });

    it('should update boolean flags correctly', async () => {
      const policy = await repo.get();
      const actorId = new UUID();

      // Capture original values before mutation
      const originalRequireUppercase = policy.attributes.requireUppercase;
      const originalRequireLowercase = policy.attributes.requireLowercase;
      const originalRequireNumber = policy.attributes.requireNumber;
      const originalRequireSpecialChar = policy.attributes.requireSpecialChar;
      const originalRequireChangeOnFirstLogin = policy.attributes.requireChangeOnFirstLogin;

      // Toggle all boolean flags
      policy.update(
        {
          requireUppercase: !originalRequireUppercase,
          requireLowercase: !originalRequireLowercase,
          requireNumber: !originalRequireNumber,
          requireSpecialChar: !originalRequireSpecialChar,
          requireChangeOnFirstLogin: !originalRequireChangeOnFirstLogin,
        },
        actorId,
      );

      const updatedPolicy = await repo.save(policy);

      expect(updatedPolicy.attributes.requireUppercase).toBe(!originalRequireUppercase);
      expect(updatedPolicy.attributes.requireLowercase).toBe(!originalRequireLowercase);
      expect(updatedPolicy.attributes.requireNumber).toBe(!originalRequireNumber);
      expect(updatedPolicy.attributes.requireSpecialChar).toBe(!originalRequireSpecialChar);
      expect(updatedPolicy.attributes.requireChangeOnFirstLogin).toBe(
        !originalRequireChangeOnFirstLogin,
      );
    });
  });

  describe('save - upsert behavior', () => {
    it('should handle multiple saves (upserts) correctly', async () => {
      const policy = await repo.get();
      const originalId = policy.id.attributes.value;

      // First update
      policy.update({ minLength: 10 }, new UUID());
      const saved1 = await repo.save(policy);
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
      const allPolicies = await db
        .selectFrom('identity.default_password_policy')
        .selectAll()
        .execute();
      expect(allPolicies).toHaveLength(1);
    });

    it('should return the saved entity with all fields', async () => {
      const policy = await repo.get();
      const actorId = new UUID();

      policy.update(
        {
          minLength: 14,
          maxLength: 150,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy);

      // Verify all attributes are present
      expect(savedPolicy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(savedPolicy.attributes).toHaveProperty('minLength');
      expect(savedPolicy.attributes).toHaveProperty('maxLength');
      expect(savedPolicy.attributes).toHaveProperty('requireUppercase');
      expect(savedPolicy.attributes).toHaveProperty('requireLowercase');
      expect(savedPolicy.attributes).toHaveProperty('requireNumber');
      expect(savedPolicy.attributes).toHaveProperty('requireSpecialChar');
      expect(savedPolicy.attributes).toHaveProperty('enforceHistory');
      expect(savedPolicy.attributes).toHaveProperty('historyCount');
      expect(savedPolicy.attributes).toHaveProperty('enableMaxAge');
      expect(savedPolicy.attributes).toHaveProperty('maxAgeDays');
      expect(savedPolicy.attributes).toHaveProperty('enableMinAge');
      expect(savedPolicy.attributes).toHaveProperty('minAgeDays');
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
    it('should handle minimum valid minLength (1)', async () => {
      const policy = await repo.get();
      policy.update({ minLength: 1 }, new UUID());

      const savedPolicy = await repo.save(policy);
      expect(savedPolicy.attributes.minLength).toBe(1);
    });

    it('should handle maximum values for counts and days', async () => {
      const policy = await repo.get();
      const actorId = new UUID();

      policy.update(
        {
          enforceHistory: true,
          historyCount: 24, // Max from validation
          enableMaxAge: true,
          maxAgeDays: 365, // Max from validation
          enableMinAge: true,
          minAgeDays: 90, // Max from validation
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy);
      expect(savedPolicy.attributes.historyCount).toBe(24);
      expect(savedPolicy.attributes.maxAgeDays).toBe(365);
      expect(savedPolicy.attributes.minAgeDays).toBe(90);
    });

    it('should handle all features enabled simultaneously', async () => {
      const policy = await repo.get();
      const actorId = new UUID();

      policy.update(
        {
          minLength: 16,
          maxLength: 64,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: true,
          enforceHistory: true,
          historyCount: 12,
          enableMaxAge: true,
          maxAgeDays: 120,
          enableMinAge: true,
          minAgeDays: 7,
          requireChangeOnFirstLogin: true,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy);

      expect(savedPolicy.attributes.minLength).toBe(16);
      expect(savedPolicy.attributes.maxLength).toBe(64);
      expect(savedPolicy.attributes.requireUppercase).toBe(true);
      expect(savedPolicy.attributes.requireLowercase).toBe(true);
      expect(savedPolicy.attributes.requireNumber).toBe(true);
      expect(savedPolicy.attributes.requireSpecialChar).toBe(true);
      expect(savedPolicy.attributes.enforceHistory).toBe(true);
      expect(savedPolicy.attributes.historyCount).toBe(12);
      expect(savedPolicy.attributes.enableMaxAge).toBe(true);
      expect(savedPolicy.attributes.maxAgeDays).toBe(120);
      expect(savedPolicy.attributes.enableMinAge).toBe(true);
      expect(savedPolicy.attributes.minAgeDays).toBe(7);
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(true);
    });

    it('should handle all features disabled simultaneously', async () => {
      const policy = await repo.get();
      const actorId = new UUID();

      policy.update(
        {
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          enforceHistory: false,
          historyCount: null,
          enableMaxAge: false,
          maxAgeDays: null,
          enableMinAge: false,
          minAgeDays: null,
          requireChangeOnFirstLogin: false,
        },
        actorId,
      );

      const savedPolicy = await repo.save(policy);

      expect(savedPolicy.attributes.requireUppercase).toBe(false);
      expect(savedPolicy.attributes.requireLowercase).toBe(false);
      expect(savedPolicy.attributes.requireNumber).toBe(false);
      expect(savedPolicy.attributes.requireSpecialChar).toBe(false);
      expect(savedPolicy.attributes.enforceHistory).toBe(false);
      expect(savedPolicy.attributes.historyCount).toBeNull();
      expect(savedPolicy.attributes.enableMaxAge).toBe(false);
      expect(savedPolicy.attributes.maxAgeDays).toBeNull();
      expect(savedPolicy.attributes.enableMinAge).toBe(false);
      expect(savedPolicy.attributes.minAgeDays).toBeNull();
      expect(savedPolicy.attributes.requireChangeOnFirstLogin).toBe(false);
    });
  });
});
