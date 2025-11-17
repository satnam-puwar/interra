import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { IncidentStatus } from '@domain/entities';
import type { IncidentStatusAttributes } from '@domain/entities/incident-status';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgIncidentStatusRepo } from './pg-incident-status-repo';

describe('PgIncidentStatusRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let incidentStatusRepo: PgIncidentStatusRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  // Increase the timeout to 60 seconds (60000ms)
  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

  afterAll(async () => {
    if (pgContainer) {
      await pgContainer.stop();
    }
  });

  afterEach(async () => {
    await db?.destroy();
  });

  beforeEach(async () => {
    if (!pgContainer) {
      throw new Error('Database container is not initialized');
    }
    await pgContainer.restoreSnapshot();
    db = new Kysely<IncidentDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    incidentStatusRepo = new PgIncidentStatusRepo(db);

    // Setup test data - this ensures we have a clean database state
  });

  function createMockIncidentStatus(overrides?: Partial<IncidentStatusAttributes>): IncidentStatus {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return IncidentStatus.create(
      {
        tenantId: tenantId,
        value: 'Test Incident Status',
        active: true,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('getByTenantId', () => {
    it('should return all active incident statuses for a tenant', async () => {
      // Create test incident statuses
      const incidentStatus1 = createMockIncidentStatus({
        value: 'Active',
      });
      const incidentStatus2 = createMockIncidentStatus({
        value: 'Closed',
      });

      // Insert them directly into the database
      await db
        .insertInto('core.incident_status')
        .values([
          {
            id: incidentStatus1.id.attributes.value,
            tenantId: testTenantId,
            value: incidentStatus1.attributes.value,
            active: incidentStatus1.attributes.active,
            createdBy: systemUserId,
            createdAt: incidentStatus1.createdAt,
            updatedBy: systemUserId,
            updatedAt: incidentStatus1.updatedAt,
          },
          {
            id: incidentStatus2.id.attributes.value,
            tenantId: testTenantId,
            value: incidentStatus2.attributes.value,
            active: incidentStatus2.attributes.active,
            createdBy: systemUserId,
            createdAt: incidentStatus2.createdAt,
            updatedBy: systemUserId,
            updatedAt: incidentStatus2.updatedAt,
          },
        ])
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);
      expect(result.every(incidentStatus => incidentStatus instanceof IncidentStatus)).toBe(true);

      // Check all incident statuses belong to the correct tenant
      result.forEach(incidentStatus => {
        expect(incidentStatus.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(incidentStatus.attributes.active).toBe(true);
      });

      // Verify specific incident statuses are included
      const values = result.map(is => is.attributes.value);
      expect(values).toContain('Active');
      expect(values).toContain('Closed');
    });

    it('should return empty array when no incident statuses exist for tenant', async () => {
      const emptyTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d499';
      const result = await incidentStatusRepo.getByTenantId(new UUID(emptyTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should only return active incident statuses', async () => {
      const activeIncidentStatus = createMockIncidentStatus({
        value: 'Active Status',
        active: true,
      });

      const inactiveIncidentStatus = createMockIncidentStatus({
        value: 'Inactive Status',
        active: false,
      });

      // Insert both incident statuses
      await db
        .insertInto('core.incident_status')
        .values([
          {
            id: activeIncidentStatus.id.attributes.value,
            tenantId: testTenantId,
            value: activeIncidentStatus.attributes.value,
            active: activeIncidentStatus.attributes.active,
            createdBy: systemUserId,
            createdAt: activeIncidentStatus.createdAt,
            updatedBy: systemUserId,
            updatedAt: activeIncidentStatus.updatedAt,
          },
          {
            id: inactiveIncidentStatus.id.attributes.value,
            tenantId: testTenantId,
            value: inactiveIncidentStatus.attributes.value,
            active: inactiveIncidentStatus.attributes.active,
            createdBy: systemUserId,
            createdAt: inactiveIncidentStatus.createdAt,
            updatedBy: systemUserId,
            updatedAt: inactiveIncidentStatus.updatedAt,
          },
        ])
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Active Status');
      expect(result[0].attributes.active).toBe(true);
    });

    it('should exclude soft-deleted incident statuses', async () => {
      const activeIncidentStatus = createMockIncidentStatus({
        value: 'Active Status',
      });

      const deletedIncidentStatus = createMockIncidentStatus({
        value: 'Deleted Status',
      });

      // Insert active incident status
      await db
        .insertInto('core.incident_status')
        .values({
          id: activeIncidentStatus.id.attributes.value,
          tenantId: testTenantId,
          value: activeIncidentStatus.attributes.value,
          active: activeIncidentStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: activeIncidentStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: activeIncidentStatus.updatedAt,
        })
        .execute();

      // Insert soft-deleted incident status
      await db
        .insertInto('core.incident_status')
        .values({
          id: deletedIncidentStatus.id.attributes.value,
          tenantId: testTenantId,
          value: deletedIncidentStatus.attributes.value,
          active: deletedIncidentStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: deletedIncidentStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: deletedIncidentStatus.updatedAt,
          deletedAt: new Date(),
        })
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Active Status');
    });

    it('should not return incident statuses from other tenants', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

      // Create incident statuses in first tenant
      const tenant1Status = createMockIncidentStatus({
        value: 'Tenant 1 Status',
        tenantId: new UUID(testTenantId),
      });

      // Create incident statuses in second tenant
      const tenant2Status = createMockIncidentStatus({
        value: 'Tenant 2 Status',
        tenantId: new UUID(secondTenantId),
      });

      await db
        .insertInto('core.incident_status')
        .values([
          {
            id: tenant1Status.id.attributes.value,
            tenantId: testTenantId,
            value: tenant1Status.attributes.value,
            active: tenant1Status.attributes.active,
            createdBy: systemUserId,
            createdAt: tenant1Status.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant1Status.updatedAt,
          },
          {
            id: tenant2Status.id.attributes.value,
            tenantId: secondTenantId,
            value: tenant2Status.attributes.value,
            active: tenant2Status.attributes.active,
            createdBy: systemUserId,
            createdAt: tenant2Status.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant2Status.updatedAt,
          },
        ])
        .execute();

      // Get incident statuses for first tenant
      const tenant1Results = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));
      expect(tenant1Results).toHaveLength(1);
      expect(tenant1Results[0].attributes.value).toBe('Tenant 1 Status');
      expect(tenant1Results[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      // Get incident statuses for second tenant
      const tenant2Results = await incidentStatusRepo.getByTenantId(new UUID(secondTenantId));
      expect(tenant2Results).toHaveLength(1);
      expect(tenant2Results[0].attributes.value).toBe('Tenant 2 Status');
      expect(tenant2Results[0].attributes.tenantId.attributes.value).toBe(secondTenantId);
    });

    it('should return incident statuses ordered by value ascending', async () => {
      const statusC = createMockIncidentStatus({ value: 'C Status' });
      const statusA = createMockIncidentStatus({ value: 'A Status' });
      const statusB = createMockIncidentStatus({ value: 'B Status' });

      // Insert in non-alphabetical order
      await db
        .insertInto('core.incident_status')
        .values([
          {
            id: statusC.id.attributes.value,
            tenantId: testTenantId,
            value: statusC.attributes.value,
            active: statusC.attributes.active,
            createdBy: systemUserId,
            createdAt: statusC.createdAt,
            updatedBy: systemUserId,
            updatedAt: statusC.updatedAt,
          },
          {
            id: statusA.id.attributes.value,
            tenantId: testTenantId,
            value: statusA.attributes.value,
            active: statusA.attributes.active,
            createdBy: systemUserId,
            createdAt: statusA.createdAt,
            updatedBy: systemUserId,
            updatedAt: statusA.updatedAt,
          },
          {
            id: statusB.id.attributes.value,
            tenantId: testTenantId,
            value: statusB.attributes.value,
            active: statusB.attributes.active,
            createdBy: systemUserId,
            createdAt: statusB.createdAt,
            updatedBy: systemUserId,
            updatedAt: statusB.updatedAt,
          },
        ])
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(3);
      expect(result[0].attributes.value).toBe('A Status');
      expect(result[1].attributes.value).toBe('B Status');
      expect(result[2].attributes.value).toBe('C Status');
    });

    it('should return incident statuses with proper entity structure', async () => {
      const incidentStatus = createMockIncidentStatus({
        value: 'Structure Test Status',
      });

      await db
        .insertInto('core.incident_status')
        .values({
          id: incidentStatus.id.attributes.value,
          tenantId: testTenantId,
          value: incidentStatus.attributes.value,
          active: incidentStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentStatus.updatedAt,
        })
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      const [returnedStatus] = result;

      // Verify complete entity structure
      expect(returnedStatus).toBeInstanceOf(IncidentStatus);
      expect(returnedStatus.id).toBeInstanceOf(UUID);
      expect(returnedStatus.createdAt).toBeInstanceOf(Date);
      expect(returnedStatus.updatedAt).toBeInstanceOf(Date);
      expect(returnedStatus.createdBy).toBeInstanceOf(UUID);
      expect(returnedStatus.updatedBy).toBeInstanceOf(UUID);

      // Verify attributes
      expect(returnedStatus.attributes.value).toBe('Structure Test Status');
      expect(returnedStatus.attributes.tenantId).toBeInstanceOf(UUID);
      expect(returnedStatus.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(returnedStatus.attributes.active).toBe(true);
    });

    it('should handle incident statuses with special characters', async () => {
      const specialStatus = createMockIncidentStatus({
        value: 'Status with "quotes" & <tags>',
      });

      await db
        .insertInto('core.incident_status')
        .values({
          id: specialStatus.id.attributes.value,
          tenantId: testTenantId,
          value: specialStatus.attributes.value,
          active: specialStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: specialStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: specialStatus.updatedAt,
        })
        .execute();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Status with "quotes" & <tags>');
    });

    it('should handle large number of incident statuses', async () => {
      // Create 25 incident statuses for the tenant
      const incidentStatusPromises = Array(25)
        .fill(null)
        .map(async (_, index) => {
          const incidentStatus = createMockIncidentStatus({
            value: `Status ${index + 1}`,
          });

          await db
            .insertInto('core.incident_status')
            .values({
              id: incidentStatus.id.attributes.value,
              tenantId: testTenantId,
              value: incidentStatus.attributes.value,
              active: incidentStatus.attributes.active,
              createdBy: systemUserId,
              createdAt: incidentStatus.createdAt,
              updatedBy: systemUserId,
              updatedAt: incidentStatus.updatedAt,
            })
            .execute();
        });

      await Promise.all(incidentStatusPromises);

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(25);
      result.forEach(incidentStatus => {
        expect(incidentStatus.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(incidentStatus.attributes.value).toMatch(/^Status \d+$/);
      });
    });

    it('should handle concurrent calls for same tenant', async () => {
      const incidentStatus = createMockIncidentStatus({
        value: 'Concurrent Test Status',
      });

      await db
        .insertInto('core.incident_status')
        .values({
          id: incidentStatus.id.attributes.value,
          tenantId: testTenantId,
          value: incidentStatus.attributes.value,
          active: incidentStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentStatus.updatedAt,
        })
        .execute();

      // Make concurrent calls
      const [result1, result2, result3] = await Promise.all([
        incidentStatusRepo.getByTenantId(new UUID(testTenantId)),
        incidentStatusRepo.getByTenantId(new UUID(testTenantId)),
        incidentStatusRepo.getByTenantId(new UUID(testTenantId)),
      ]);

      // All should return the same results
      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result3).toHaveLength(1);

      // Verify they contain the same incident status (by ID)
      const id1 = result1[0].id.attributes.value;
      const id2 = result2[0].id.attributes.value;
      const id3 = result3[0].id.attributes.value;

      expect(id1).toBe(id2);
      expect(id2).toBe(id3);
    });

    it('should handle non-existent tenant ID gracefully', async () => {
      const nonExistentTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await incidentStatusRepo.getByTenantId(new UUID(nonExistentTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('getById', () => {
    it('should return null for non-existent id', async () => {
      const notFound = await incidentStatusRepo.getById(new UUID('00000000-0000-0000-0000-000000000000'));
      expect(notFound).toBeNull();
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct IncidentStatus entities from database data', async () => {
      const incidentStatus = createMockIncidentStatus({
        value: 'Reconstruction Test',
      });

      await db
        .insertInto('core.incident_status')
        .values({
          id: incidentStatus.id.attributes.value,
          tenantId: testTenantId,
          value: incidentStatus.attributes.value,
          active: incidentStatus.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentStatus.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentStatus.updatedAt,
        })
        .execute();

      const rawData = await db
        .selectFrom('core.incident_status')
        .where('id', '=', incidentStatus.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const result = await incidentStatusRepo.getByTenantId(new UUID(testTenantId));
      const [foundStatus] = result;

      expect(foundStatus).toBeInstanceOf(IncidentStatus);
      expect(foundStatus.attributes.value).toBe('Reconstruction Test');
      expect(foundStatus.createdAt).toBeInstanceOf(Date);
      expect(foundStatus.updatedAt).toBeInstanceOf(Date);
    });
  });
});
