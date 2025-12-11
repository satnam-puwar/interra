import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { IncidentType } from '@domain/entities';
import type { IncidentTypeAttributes } from '@domain/entities/incident-type';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgIncidentTypeRepo } from './pg-incident-type-repo';

describe('PgIncidentTypeRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let incidentTypeRepo: PgIncidentTypeRepo;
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
    incidentTypeRepo = new PgIncidentTypeRepo(db);

    // Setup test data - this ensures we have a clean database state
  });

  function createMockIncidentType(overrides?: Partial<IncidentTypeAttributes>): IncidentType {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return IncidentType.create(
      {
        tenantId: tenantId,
        value: 'Test Incident Type',
        active: true,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('getByTenantId', () => {
    it('should return all active incident types for a tenant', async () => {
      // Create test incident types
      const incidentType1 = createMockIncidentType({
        value: 'Fire',
        description: 'Wildfire incident',
      });
      const incidentType2 = createMockIncidentType({
        value: 'Flood',
        description: 'Flooding incident',
      });

      // Insert them directly into the database
      await db
        .insertInto('core.incident_type')
        .values([
          {
            id: incidentType1.id.attributes.value,
            tenantId: testTenantId,
            value: incidentType1.attributes.value,
            description: incidentType1.attributes.description,
            active: incidentType1.attributes.active,
            createdBy: systemUserId,
            createdAt: incidentType1.createdAt,
            updatedBy: systemUserId,
            updatedAt: incidentType1.updatedAt,
          },
          {
            id: incidentType2.id.attributes.value,
            tenantId: testTenantId,
            value: incidentType2.attributes.value,
            description: incidentType2.attributes.description,
            active: incidentType2.attributes.active,
            createdBy: systemUserId,
            createdAt: incidentType2.createdAt,
            updatedBy: systemUserId,
            updatedAt: incidentType2.updatedAt,
          },
        ])
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);
      expect(result.every(incidentType => incidentType instanceof IncidentType)).toBe(true);

      // Check all incident types belong to the correct tenant
      result.forEach(incidentType => {
        expect(incidentType.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(incidentType.attributes.active).toBe(true);
      });

      // Verify specific incident types are included
      const values = result.map(it => it.attributes.value);
      expect(values).toContain('Fire');
      expect(values).toContain('Flood');
    });

    it('should return empty array when no incident types exist for tenant', async () => {
      const emptyTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d499';
      const result = await incidentTypeRepo.getByTenantId(new UUID(emptyTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should only return active incident types', async () => {
      const activeIncidentType = createMockIncidentType({
        value: 'Active Type',
        active: true,
      });

      const inactiveIncidentType = createMockIncidentType({
        value: 'Inactive Type',
        active: false,
      });

      // Insert both incident types
      await db
        .insertInto('core.incident_type')
        .values([
          {
            id: activeIncidentType.id.attributes.value,
            tenantId: testTenantId,
            value: activeIncidentType.attributes.value,
            description: activeIncidentType.attributes.description,
            active: activeIncidentType.attributes.active,
            createdBy: systemUserId,
            createdAt: activeIncidentType.createdAt,
            updatedBy: systemUserId,
            updatedAt: activeIncidentType.updatedAt,
          },
          {
            id: inactiveIncidentType.id.attributes.value,
            tenantId: testTenantId,
            value: inactiveIncidentType.attributes.value,
            description: inactiveIncidentType.attributes.description,
            active: inactiveIncidentType.attributes.active,
            createdBy: systemUserId,
            createdAt: inactiveIncidentType.createdAt,
            updatedBy: systemUserId,
            updatedAt: inactiveIncidentType.updatedAt,
          },
        ])
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Active Type');
      expect(result[0].attributes.active).toBe(true);
    });

    it('should exclude soft-deleted incident types', async () => {
      const activeIncidentType = createMockIncidentType({
        value: 'Active Type',
      });

      const deletedIncidentType = createMockIncidentType({
        value: 'Deleted Type',
      });

      // Insert active incident type
      await db
        .insertInto('core.incident_type')
        .values({
          id: activeIncidentType.id.attributes.value,
          tenantId: testTenantId,
          value: activeIncidentType.attributes.value,
          description: activeIncidentType.attributes.description,
          active: activeIncidentType.attributes.active,
          createdBy: systemUserId,
          createdAt: activeIncidentType.createdAt,
          updatedBy: systemUserId,
          updatedAt: activeIncidentType.updatedAt,
        })
        .execute();

      // Insert soft-deleted incident type
      await db
        .insertInto('core.incident_type')
        .values({
          id: deletedIncidentType.id.attributes.value,
          tenantId: testTenantId,
          value: deletedIncidentType.attributes.value,
          description: deletedIncidentType.attributes.description,
          active: deletedIncidentType.attributes.active,
          createdBy: systemUserId,
          createdAt: deletedIncidentType.createdAt,
          updatedBy: systemUserId,
          updatedAt: deletedIncidentType.updatedAt,
          deletedAt: new Date(),
        })
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Active Type');
    });

    it('should return incident types with null and non-null descriptions', async () => {
      const typeWithDescription = createMockIncidentType({
        value: 'Type With Description',
        description: 'This has a description',
      });

      const typeWithoutDescription = createMockIncidentType({
        value: 'Type Without Description',
      });

      await db
        .insertInto('core.incident_type')
        .values([
          {
            id: typeWithDescription.id.attributes.value,
            tenantId: testTenantId,
            value: typeWithDescription.attributes.value,
            description: typeWithDescription.attributes.description,
            active: typeWithDescription.attributes.active,
            createdBy: systemUserId,
            createdAt: typeWithDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: typeWithDescription.updatedAt,
          },
          {
            id: typeWithoutDescription.id.attributes.value,
            tenantId: testTenantId,
            value: typeWithoutDescription.attributes.value,
            description: typeWithoutDescription.attributes.description,
            active: typeWithoutDescription.attributes.active,
            createdBy: systemUserId,
            createdAt: typeWithoutDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: typeWithoutDescription.updatedAt,
          },
        ])
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);

      const withDesc = result.find(it => it.attributes.value === 'Type With Description');
      const withoutDesc = result.find(it => it.attributes.value === 'Type Without Description');

      expect(withDesc?.attributes.description).toBe('This has a description');
      expect(withoutDesc?.attributes.description).toBeUndefined();
    });

    it('should not return incident types from other tenants', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

      // Create incident types in first tenant
      const tenant1Type = createMockIncidentType({
        value: 'Tenant 1 Type',
        tenantId: new UUID(testTenantId),
      });

      // Create incident types in second tenant
      const tenant2Type = createMockIncidentType({
        value: 'Tenant 2 Type',
        tenantId: new UUID(secondTenantId),
      });

      await db
        .insertInto('core.incident_type')
        .values([
          {
            id: tenant1Type.id.attributes.value,
            tenantId: testTenantId,
            value: tenant1Type.attributes.value,
            description: tenant1Type.attributes.description,
            active: tenant1Type.attributes.active,
            createdBy: systemUserId,
            createdAt: tenant1Type.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant1Type.updatedAt,
          },
          {
            id: tenant2Type.id.attributes.value,
            tenantId: secondTenantId,
            value: tenant2Type.attributes.value,
            description: tenant2Type.attributes.description,
            active: tenant2Type.attributes.active,
            createdBy: systemUserId,
            createdAt: tenant2Type.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant2Type.updatedAt,
          },
        ])
        .execute();

      // Get incident types for first tenant
      const tenant1Results = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));
      expect(tenant1Results).toHaveLength(1);
      expect(tenant1Results[0].attributes.value).toBe('Tenant 1 Type');
      expect(tenant1Results[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      // Get incident types for second tenant
      const tenant2Results = await incidentTypeRepo.getByTenantId(new UUID(secondTenantId));
      expect(tenant2Results).toHaveLength(1);
      expect(tenant2Results[0].attributes.value).toBe('Tenant 2 Type');
      expect(tenant2Results[0].attributes.tenantId.attributes.value).toBe(secondTenantId);
    });

    it('should return incident types ordered by value ascending', async () => {
      const typeC = createMockIncidentType({ value: 'C Type' });
      const typeA = createMockIncidentType({ value: 'A Type' });
      const typeB = createMockIncidentType({ value: 'B Type' });

      // Insert in non-alphabetical order
      await db
        .insertInto('core.incident_type')
        .values([
          {
            id: typeC.id.attributes.value,
            tenantId: testTenantId,
            value: typeC.attributes.value,
            description: typeC.attributes.description,
            active: typeC.attributes.active,
            createdBy: systemUserId,
            createdAt: typeC.createdAt,
            updatedBy: systemUserId,
            updatedAt: typeC.updatedAt,
          },
          {
            id: typeA.id.attributes.value,
            tenantId: testTenantId,
            value: typeA.attributes.value,
            description: typeA.attributes.description,
            active: typeA.attributes.active,
            createdBy: systemUserId,
            createdAt: typeA.createdAt,
            updatedBy: systemUserId,
            updatedAt: typeA.updatedAt,
          },
          {
            id: typeB.id.attributes.value,
            tenantId: testTenantId,
            value: typeB.attributes.value,
            description: typeB.attributes.description,
            active: typeB.attributes.active,
            createdBy: systemUserId,
            createdAt: typeB.createdAt,
            updatedBy: systemUserId,
            updatedAt: typeB.updatedAt,
          },
        ])
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(3);
      expect(result[0].attributes.value).toBe('A Type');
      expect(result[1].attributes.value).toBe('B Type');
      expect(result[2].attributes.value).toBe('C Type');
    });

    it('should return incident types with proper entity structure', async () => {
      const incidentType = createMockIncidentType({
        value: 'Structure Test Type',
        description: 'Testing complete structure',
      });

      await db
        .insertInto('core.incident_type')
        .values({
          id: incidentType.id.attributes.value,
          tenantId: testTenantId,
          value: incidentType.attributes.value,
          description: incidentType.attributes.description,
          active: incidentType.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentType.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentType.updatedAt,
        })
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      const [returnedType] = result;

      // Verify complete entity structure
      expect(returnedType).toBeInstanceOf(IncidentType);
      expect(returnedType.id).toBeInstanceOf(UUID);
      expect(returnedType.createdAt).toBeInstanceOf(Date);
      expect(returnedType.updatedAt).toBeInstanceOf(Date);
      expect(returnedType.createdBy).toBeInstanceOf(UUID);
      expect(returnedType.updatedBy).toBeInstanceOf(UUID);

      // Verify attributes
      expect(returnedType.attributes.value).toBe('Structure Test Type');
      expect(returnedType.attributes.description).toBe('Testing complete structure');
      expect(returnedType.attributes.tenantId).toBeInstanceOf(UUID);
      expect(returnedType.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(returnedType.attributes.active).toBe(true);
    });

    it('should handle incident types with special characters', async () => {
      const specialType = createMockIncidentType({
        value: 'Type with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      await db
        .insertInto('core.incident_type')
        .values({
          id: specialType.id.attributes.value,
          tenantId: testTenantId,
          value: specialType.attributes.value,
          description: specialType.attributes.description,
          active: specialType.attributes.active,
          createdBy: systemUserId,
          createdAt: specialType.createdAt,
          updatedBy: systemUserId,
          updatedAt: specialType.updatedAt,
        })
        .execute();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Type with "quotes" & <tags>');
      expect(result[0].attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of incident types', async () => {
      // Create 25 incident types for the tenant
      const incidentTypePromises = Array(25)
        .fill(null)
        .map(async (_, index) => {
          const incidentType = createMockIncidentType({
            value: `Type ${index + 1}`,
            description: `Description for type ${index + 1}`,
          });

          await db
            .insertInto('core.incident_type')
            .values({
              id: incidentType.id.attributes.value,
              tenantId: testTenantId,
              value: incidentType.attributes.value,
              description: incidentType.attributes.description,
              active: incidentType.attributes.active,
              createdBy: systemUserId,
              createdAt: incidentType.createdAt,
              updatedBy: systemUserId,
              updatedAt: incidentType.updatedAt,
            })
            .execute();
        });

      await Promise.all(incidentTypePromises);

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(25);
      result.forEach(incidentType => {
        expect(incidentType.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(incidentType.attributes.value).toMatch(/^Type \d+$/);
      });
    });

    it('should handle concurrent calls for same tenant', async () => {
      const incidentType = createMockIncidentType({
        value: 'Concurrent Test Type',
      });

      await db
        .insertInto('core.incident_type')
        .values({
          id: incidentType.id.attributes.value,
          tenantId: testTenantId,
          value: incidentType.attributes.value,
          description: incidentType.attributes.description,
          active: incidentType.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentType.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentType.updatedAt,
        })
        .execute();

      // Make concurrent calls
      const [result1, result2, result3] = await Promise.all([
        incidentTypeRepo.getByTenantId(new UUID(testTenantId)),
        incidentTypeRepo.getByTenantId(new UUID(testTenantId)),
        incidentTypeRepo.getByTenantId(new UUID(testTenantId)),
      ]);

      // All should return the same results
      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result3).toHaveLength(1);

      // Verify they contain the same incident type (by ID)
      const id1 = result1[0].id.attributes.value;
      const id2 = result2[0].id.attributes.value;
      const id3 = result3[0].id.attributes.value;

      expect(id1).toBe(id2);
      expect(id2).toBe(id3);
    });

    it('should handle non-existent tenant ID gracefully', async () => {
      const nonExistentTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await incidentTypeRepo.getByTenantId(new UUID(nonExistentTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('getById', () => {
    it('should return null for non-existent id', async () => {
      const notFound = await incidentTypeRepo.getById(new UUID('00000000-0000-0000-0000-000000000000'));
      expect(notFound).toBeNull();
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct IncidentType entities from database data', async () => {
      const incidentType = createMockIncidentType({
        value: 'Reconstruction Test',
        description: 'Testing entity reconstruction',
      });

      await db
        .insertInto('core.incident_type')
        .values({
          id: incidentType.id.attributes.value,
          tenantId: testTenantId,
          value: incidentType.attributes.value,
          description: incidentType.attributes.description,
          active: incidentType.attributes.active,
          createdBy: systemUserId,
          createdAt: incidentType.createdAt,
          updatedBy: systemUserId,
          updatedAt: incidentType.updatedAt,
        })
        .execute();

      const rawData = await db
        .selectFrom('core.incident_type')
        .where('id', '=', incidentType.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const result = await incidentTypeRepo.getByTenantId(new UUID(testTenantId));
      const [foundType] = result;

      expect(foundType).toBeInstanceOf(IncidentType);
      expect(foundType.attributes.value).toBe('Reconstruction Test');
      expect(foundType.attributes.description).toBe('Testing entity reconstruction');
      expect(foundType.createdAt).toBeInstanceOf(Date);
      expect(foundType.updatedAt).toBeInstanceOf(Date);
    });
  });
});
