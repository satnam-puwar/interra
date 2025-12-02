import { describe, it, expect, afterAll, beforeAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { TenantSessionSettings } from '@domain/entities/tenant-session-settings';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgTenantSessionSettingsRepo } from './pg-tenant-session-settings-repo';
import { CamelCasePlugin } from 'kysely';

describe('PgTenantSessionSettingsRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgTenantSessionSettingsRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  const systemUserId = '00000000-0000-0000-0000-000000000000';

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
  }, 60000);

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
    repo = new PgTenantSessionSettingsRepo(db);
  });

  async function createTenant(tenantId: UUID): Promise<void> {
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: `Test Tenant ${tenantId.attributes.value.substring(0, 8)}`,
        contactEmail: `test-${tenantId.attributes.value.substring(0, 8)}@example.com`,
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
        isActive: true,
        isPublic: false,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();
  }

  function createMockTenantSessionSettings(
    tenantId: UUID,
    overrides?: { maxConcurrentSessions?: number; maxInactivePeriodSeconds?: number },
  ): TenantSessionSettings {
    return TenantSessionSettings.create(
      {
        tenantId,
        maxConcurrentSessions: overrides?.maxConcurrentSessions ?? 5,
        maxInactivePeriodSeconds: overrides?.maxInactivePeriodSeconds ?? 3600,
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    );
  }

  describe('getTenantSessionSettings', () => {
    it('should return null when no settings exist for tenant', async () => {
      const tenantId = new UUID();
      const result = await repo.getTenantSessionSettings(tenantId);
      expect(result).toBeNull();
    });

    it('should retrieve existing settings for tenant', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      });

      // Insert settings first
      await repo.save(settings);

      // Retrieve settings
      const result = await repo.getTenantSessionSettings(tenantId);

      expect(result).not.toBeNull();
      expect(result).toBeInstanceOf(TenantSessionSettings);
      expect(result!.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(result!.maxConcurrentSessions).toBe(10);
      expect(result!.maxInactivePeriodSeconds).toBe(7200);
    });

    it('should return null for different tenant', async () => {
      const tenantId1 = new UUID();
      const tenantId2 = new UUID();
      await createTenant(tenantId1);

      const settings = createMockTenantSessionSettings(tenantId1);
      await repo.save(settings);

      const result = await repo.getTenantSessionSettings(tenantId2);
      expect(result).toBeNull();
    });
  });

  describe('save - insert (create)', () => {
    it('should insert new settings when none exist', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });

      const savedSettings = await repo.save(settings);

      expect(savedSettings).toBeInstanceOf(TenantSessionSettings);
      expect(savedSettings.id.attributes.value).toBe(settings.id.attributes.value);
      expect(savedSettings.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(savedSettings.maxConcurrentSessions).toBe(5);
      expect(savedSettings.maxInactivePeriodSeconds).toBe(3600);

      // Verify persistence
      const retrieved = await repo.getTenantSessionSettings(tenantId);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.maxConcurrentSessions).toBe(5);
      expect(retrieved!.maxInactivePeriodSeconds).toBe(3600);
    });

    it('should preserve metadata fields on insert', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const actorId = new UUID();
      const settings = TenantSessionSettings.create(
        {
          tenantId,
          maxConcurrentSessions: 3,
          maxInactivePeriodSeconds: 1800,
        },
        {
          id: new UUID(),
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: actorId,
          updatedBy: actorId,
        },
      );

      const savedSettings = await repo.save(settings);

      expect(savedSettings.createdBy.attributes.value).toBe(actorId.attributes.value);
      expect(savedSettings.updatedBy.attributes.value).toBe(actorId.attributes.value);
      expect(savedSettings.createdAt).toBeInstanceOf(Date);
      expect(savedSettings.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('save - update (upsert)', () => {
    it('should update existing settings using upsert', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const initialSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });

      // Insert initial settings
      const saved = await repo.save(initialSettings);
      const originalId = saved.id.attributes.value;
      const originalCreatedBy = saved.createdBy.attributes.value;
      const originalCreatedAt = saved.createdAt;

      // Update settings
      const actorId = new UUID();
      saved.updateSettings(
        {
          maxConcurrentSessions: 10,
          maxInactivePeriodSeconds: 7200,
        },
        actorId,
      );

      const updatedSettings = await repo.save(saved);

      // Verify updates
      expect(updatedSettings.id.attributes.value).toBe(originalId);
      expect(updatedSettings.maxConcurrentSessions).toBe(10);
      expect(updatedSettings.maxInactivePeriodSeconds).toBe(7200);

      // Verify metadata: createdBy and createdAt should be preserved
      expect(updatedSettings.createdBy.attributes.value).toBe(originalCreatedBy);
      expect(updatedSettings.createdAt.getTime()).toBe(originalCreatedAt.getTime());

      // Verify updatedBy and updatedAt were changed
      expect(updatedSettings.updatedBy.attributes.value).toBe(actorId.attributes.value);
      expect(updatedSettings.updatedAt.getTime()).toBeGreaterThanOrEqual(originalCreatedAt.getTime());

      // Verify persistence
      const retrieved = await repo.getTenantSessionSettings(tenantId);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.maxConcurrentSessions).toBe(10);
      expect(retrieved!.maxInactivePeriodSeconds).toBe(7200);
    });

    it('should handle partial updates correctly', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const initialSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });

      const saved = await repo.save(initialSettings);
      const originalMaxInactivePeriodSeconds = saved.maxInactivePeriodSeconds;

      // Update only maxConcurrentSessions
      const actorId = new UUID();
      saved.updateSettings(
        {
          maxConcurrentSessions: 15,
        },
        actorId,
      );

      const updatedSettings = await repo.save(saved);

      // Verify partial update
      expect(updatedSettings.maxConcurrentSessions).toBe(15);
      expect(updatedSettings.maxInactivePeriodSeconds).toBe(originalMaxInactivePeriodSeconds);
    });

    it('should handle multiple saves (upserts) correctly', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId);
      const saved1 = await repo.save(settings);
      const originalId = saved1.id.attributes.value;

      // First update
      saved1.updateSettings({ maxConcurrentSessions: 10 }, new UUID());
      const saved2 = await repo.save(saved1);
      expect(saved2.maxConcurrentSessions).toBe(10);
      expect(saved2.id.attributes.value).toBe(originalId);

      // Second update
      saved2.updateSettings({ maxConcurrentSessions: 15 }, new UUID());
      const saved3 = await repo.save(saved2);
      expect(saved3.maxConcurrentSessions).toBe(15);
      expect(saved3.id.attributes.value).toBe(originalId);

      // Verify only one record exists
      const allSettings = await db
        .selectFrom('identity.tenant_session_settings')
        .selectAll()
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();
      expect(allSettings).toHaveLength(1);
    });

    it('should return the saved entity with all fields', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId);
      const saved = await repo.save(settings);

      // Verify all attributes are present
      expect(saved).toBeInstanceOf(TenantSessionSettings);
      expect(saved.attributes).toHaveProperty('tenantId');
      expect(saved.attributes).toHaveProperty('maxConcurrentSessions');
      expect(saved.attributes).toHaveProperty('maxInactivePeriodSeconds');

      // Verify metadata
      expect(saved.id).toBeInstanceOf(UUID);
      expect(saved.createdAt).toBeInstanceOf(Date);
      expect(saved.updatedAt).toBeInstanceOf(Date);
      expect(saved.createdBy).toBeInstanceOf(UUID);
      expect(saved.updatedBy).toBeInstanceOf(UUID);
    });
  });

  describe('edge cases', () => {
    it('should handle minimum valid values', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 1,
        maxInactivePeriodSeconds: 1,
      });

      const savedSettings = await repo.save(settings);
      expect(savedSettings.maxConcurrentSessions).toBe(1);
      expect(savedSettings.maxInactivePeriodSeconds).toBe(1);
    });

    it('should handle large values', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 1000,
        maxInactivePeriodSeconds: 86400, // 24 hours
      });

      const savedSettings = await repo.save(settings);
      expect(savedSettings.maxConcurrentSessions).toBe(1000);
      expect(savedSettings.maxInactivePeriodSeconds).toBe(86400);
    });

    it('should handle concurrent updates for same tenant', async () => {
      const tenantId = new UUID();
      await createTenant(tenantId);
      const settings1 = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });

      const saved1 = await repo.save(settings1);

      // Simulate concurrent update
      const settings2 = TenantSessionSettings.create(
        {
          tenantId,
          maxConcurrentSessions: 10,
          maxInactivePeriodSeconds: 7200,
        },
        {
          id: saved1.id,
          createdAt: saved1.createdAt,
          updatedAt: new Date(),
          createdBy: saved1.createdBy,
          updatedBy: new UUID(),
        },
      );

      const saved2 = await repo.save(settings2);

      // Last save should win (upsert behavior)
      expect(saved2.maxConcurrentSessions).toBe(10);
      expect(saved2.maxInactivePeriodSeconds).toBe(7200);
    });
  });
});
