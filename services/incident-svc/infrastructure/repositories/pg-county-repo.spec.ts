import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin, sql } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { County } from '@domain/entities';
import type { CountyAttributes } from '@domain/entities/county';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgCountyRepo } from './pg-county-repo';

describe('PgCountyRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let countyRepo: PgCountyRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const testStateId1 = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testStateId2 = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';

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
    countyRepo = new PgCountyRepo(db);

    // Clear existing counties from seed data (counties are global lookup data)
    await db.deleteFrom('lookup.counties').execute();

    // Insert test states that counties will reference
    await db
      .insertInto('lookup.states')
      .values([
        {
          id: testStateId1,
          fipsState: '01',
          name: 'Alabama',
          geom: sql`ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)`,
        },
        {
          id: testStateId2,
          fipsState: '02',
          name: 'Alaska',
          geom: sql`ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)`,
        },
      ])
      .execute();
  });

  function createMockCounty(overrides?: Partial<CountyAttributes>, id?: UUID): County {
    const stateId = overrides?.stateId ?? new UUID(testStateId1);
    return new County(id ?? new UUID(), {
      stateId: stateId,
      fipsCounty: '001',
      fipsCode: '01001',
      name: 'Test County',
      ...overrides,
    });
  }

  describe('getAll', () => {
    it('should return all counties', async () => {
      const county1 = createMockCounty({
        name: 'Autauga County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });
      const county2 = createMockCounty({
        name: 'Baldwin County',
        fipsCounty: '003',
        fipsCode: '01003',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values([
          {
            id: county1.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county1.attributes.fipsCounty,
            fipsCode: county1.attributes.fipsCode,
            name: county1.attributes.name,
          },
          {
            id: county2.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county2.attributes.fipsCounty,
            fipsCode: county2.attributes.fipsCode,
            name: county2.attributes.name,
          },
        ])
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(2);
      expect(result.every(county => county instanceof County)).toBe(true);

      const names = result.map(c => c.attributes.name);
      expect(names).toContain('Autauga County');
      expect(names).toContain('Baldwin County');
    });

    it('should return empty array when no counties exist', async () => {
      const result = await countyRepo.getAll();

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should return counties from multiple states', async () => {
      const county1 = createMockCounty({
        name: 'State 1 County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      const county2 = createMockCounty({
        name: 'State 2 County',
        fipsCounty: '001',
        fipsCode: '02001',
        stateId: new UUID(testStateId2),
      });

      await db
        .insertInto('lookup.counties')
        .values([
          {
            id: county1.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county1.attributes.fipsCounty,
            fipsCode: county1.attributes.fipsCode,
            name: county1.attributes.name,
          },
          {
            id: county2.id.attributes.value,
            stateId: testStateId2,
            fipsCounty: county2.attributes.fipsCounty,
            fipsCode: county2.attributes.fipsCode,
            name: county2.attributes.name,
          },
        ])
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(2);

      const state1Counties = result.filter(c => c.attributes.stateId.attributes.value === testStateId1);
      const state2Counties = result.filter(c => c.attributes.stateId.attributes.value === testStateId2);

      expect(state1Counties).toHaveLength(1);
      expect(state2Counties).toHaveLength(1);
      expect(state1Counties[0].attributes.name).toBe('State 1 County');
      expect(state2Counties[0].attributes.name).toBe('State 2 County');
    });

    it('should return counties ordered by name ascending', async () => {
      const countyC = createMockCounty({ name: 'C County', fipsCounty: '003', fipsCode: '01003' });
      const countyA = createMockCounty({ name: 'A County', fipsCounty: '001', fipsCode: '01001' });
      const countyB = createMockCounty({ name: 'B County', fipsCounty: '002', fipsCode: '01002' });

      await db
        .insertInto('lookup.counties')
        .values([
          {
            id: countyC.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: countyC.attributes.fipsCounty,
            fipsCode: countyC.attributes.fipsCode,
            name: countyC.attributes.name,
          },
          {
            id: countyA.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: countyA.attributes.fipsCounty,
            fipsCode: countyA.attributes.fipsCode,
            name: countyA.attributes.name,
          },
          {
            id: countyB.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: countyB.attributes.fipsCounty,
            fipsCode: countyB.attributes.fipsCode,
            name: countyB.attributes.name,
          },
        ])
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(3);
      expect(result[0].attributes.name).toBe('A County');
      expect(result[1].attributes.name).toBe('B County');
      expect(result[2].attributes.name).toBe('C County');
    });

    it('should return counties with proper entity structure', async () => {
      const county = createMockCounty({
        name: 'Structure Test County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(1);
      const [returnedCounty] = result;

      expect(returnedCounty).toBeInstanceOf(County);
      expect(returnedCounty.id).toBeInstanceOf(UUID);

      expect(returnedCounty.attributes.name).toBe('Structure Test County');
      expect(returnedCounty.attributes.fipsCounty).toBe('001');
      expect(returnedCounty.attributes.fipsCode).toBe('01001');
      expect(returnedCounty.attributes.stateId).toBeInstanceOf(UUID);
      expect(returnedCounty.attributes.stateId.attributes.value).toBe(testStateId1);
    });

    it('should handle counties with special characters', async () => {
      const specialCounty = createMockCounty({
        name: 'O\'Brien County & "Special" <County>',
        fipsCounty: '141',
        fipsCode: '19141',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: specialCounty.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: specialCounty.attributes.fipsCounty,
          fipsCode: specialCounty.attributes.fipsCode,
          name: specialCounty.attributes.name,
        })
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('O\'Brien County & "Special" <County>');
    });

    it('should handle large number of counties', async () => {
      const countyPromises = Array(100)
        .fill(null)
        .map(async (_, index) => {
          const county = createMockCounty({
            name: `County ${index + 1}`,
            fipsCounty: index.toString().padStart(3, '0'),
            fipsCode: `01${index.toString().padStart(3, '0')}`,
            stateId: new UUID(testStateId1),
          });

          await db
            .insertInto('lookup.counties')
            .values({
              id: county.id.attributes.value,
              stateId: testStateId1,
              fipsCounty: county.attributes.fipsCounty,
              fipsCode: county.attributes.fipsCode,
              name: county.attributes.name,
            })
            .execute();
        });

      await Promise.all(countyPromises);

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(100);
      result.forEach(county => {
        expect(county.attributes.name).toMatch(/^County \d+$/);
      });
    });

    it('should handle concurrent calls', async () => {
      const county = createMockCounty({
        name: 'Concurrent Test County',
        fipsCounty: '001',
        fipsCode: '01001',
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      const [result1, result2, result3] = await Promise.all([
        countyRepo.getAll(),
        countyRepo.getAll(),
        countyRepo.getAll(),
      ]);

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result3).toHaveLength(1);

      const id1 = result1[0].id.attributes.value;
      const id2 = result2[0].id.attributes.value;
      const id3 = result3[0].id.attributes.value;

      expect(id1).toBe(id2);
      expect(id2).toBe(id3);
    });

    it('should return all counties regardless of any filtering (global data)', async () => {
      const counties = Array(10)
        .fill(null)
        .map((_, index) =>
          createMockCounty({
            name: `Global County ${index + 1}`,
            fipsCounty: index.toString().padStart(3, '0'),
            fipsCode: `01${index.toString().padStart(3, '0')}`,
            stateId: new UUID(testStateId1),
          }),
        );

      for (const county of counties) {
        await db
          .insertInto('lookup.counties')
          .values({
            id: county.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county.attributes.fipsCounty,
            fipsCode: county.attributes.fipsCode,
            name: county.attributes.name,
          })
          .execute();
      }

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(10);
      expect(result.every(c => c.attributes.name.startsWith('Global County'))).toBe(true);
    });

    it('should handle counties with various FIPS codes', async () => {
      const county1 = createMockCounty({
        name: 'County with Standard FIPS',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      const county2 = createMockCounty({
        name: 'County with Large FIPS',
        fipsCounty: '999',
        fipsCode: '01999',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values([
          {
            id: county1.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county1.attributes.fipsCounty,
            fipsCode: county1.attributes.fipsCode,
            name: county1.attributes.name,
          },
          {
            id: county2.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county2.attributes.fipsCounty,
            fipsCode: county2.attributes.fipsCode,
            name: county2.attributes.name,
          },
        ])
        .execute();

      const result = await countyRepo.getAll();

      expect(result).toHaveLength(2);

      const standardFips = result.find(c => c.attributes.fipsCounty === '001');
      const largeFips = result.find(c => c.attributes.fipsCounty === '999');

      expect(standardFips).toBeDefined();
      expect(largeFips).toBeDefined();
      expect(standardFips?.attributes.fipsCode).toBe('01001');
      expect(largeFips?.attributes.fipsCode).toBe('01999');
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct County entities from database data', async () => {
      const county = createMockCounty({
        name: 'Reconstruction Test',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      const rawData = await db
        .selectFrom('lookup.counties')
        .where('id', '=', county.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const result = await countyRepo.getAll();
      const [foundCounty] = result;

      expect(foundCounty).toBeInstanceOf(County);
      expect(foundCounty.attributes.name).toBe('Reconstruction Test');
      expect(foundCounty.attributes.fipsCounty).toBe('001');
      expect(foundCounty.attributes.fipsCode).toBe('01001');
    });

    it('should reconstruct counties with correct stateId references', async () => {
      const county = createMockCounty({
        name: 'StateId Test County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      const result = await countyRepo.getAll();
      const [foundCounty] = result;

      expect(foundCounty.attributes.stateId).toBeInstanceOf(UUID);
      expect(foundCounty.attributes.stateId.attributes.value).toBe(testStateId1);
    });
  });

  describe('edge cases', () => {
    it('should handle database connection issues gracefully', async () => {
      await db.destroy();

      await expect(countyRepo.getAll()).rejects.toThrow();
    });

    it('should return consistent results for repeated calls', async () => {
      const county = createMockCounty({
        name: 'Consistency Test County',
        fipsCounty: '001',
        fipsCode: '01001',
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      const result1 = await countyRepo.getAll();
      const result2 = await countyRepo.getAll();

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result1[0].id.attributes.value).toBe(result2[0].id.attributes.value);
      expect(result1[0].attributes.name).toBe(result2[0].attributes.name);
    });
  });

  describe('getByIncidentId', () => {
    const testTenantId = 'a47ac10b-58cc-4372-a567-0e02b2c3d490';
    const testIncidentId = 'b47ac10b-58cc-4372-a567-0e02b2c3d491';
    const systemUserId = 'c47ac10b-58cc-4372-a567-0e02b2c3d479';

    beforeEach(async () => {
      // Create incident type and status
      const incidentType = await db
        .insertInto('core.incident_type')
        .values({
          tenantId: testTenantId,
          value: 'Wildfire',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returning('id')
        .executeTakeFirst();

      const incidentStatus = await db
        .insertInto('core.incident_status')
        .values({
          tenantId: testTenantId,
          value: 'Active',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returning('id')
        .executeTakeFirst();

      // Create test incident
      if (incidentType && incidentStatus) {
        await db
          .insertInto('core.incidents')
          .values({
            id: testIncidentId,
            tenantId: testTenantId,
            name: 'Test Incident',
            incidentTypeId: incidentType.id,
            incidentStatus: incidentStatus.id,
            state: '01',
            startedAt: new Date(),
            isPublic: false,
            hasAttachments: false,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          })
          .execute();
      }
    });

    it('should return counties associated with an incident', async () => {
      const county1 = createMockCounty({
        name: 'Jefferson County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      const county2 = createMockCounty({
        name: 'Madison County',
        fipsCounty: '003',
        fipsCode: '01003',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values([
          {
            id: county1.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county1.attributes.fipsCounty,
            fipsCode: county1.attributes.fipsCode,
            name: county1.attributes.name,
          },
          {
            id: county2.id.attributes.value,
            stateId: testStateId1,
            fipsCounty: county2.attributes.fipsCounty,
            fipsCode: county2.attributes.fipsCode,
            name: county2.attributes.name,
          },
        ])
        .execute();

      await db
        .insertInto('core.incident_counties')
        .values([
          {
            tenantId: testTenantId,
            incidentId: testIncidentId,
            countyId: county1.id.attributes.value,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: testIncidentId,
            countyId: county2.id.attributes.value,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      const result = await countyRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(result).toHaveLength(2);
      expect(result[0].id).toBeInstanceOf(UUID);
      expect(result[0].attributes.stateId).toBeInstanceOf(UUID);
      expect(result.map(c => c.attributes.name)).toContain('Jefferson County');
      expect(result.map(c => c.attributes.name)).toContain('Madison County');
    });

    it('should return empty array when incident has no counties', async () => {
      const result = await countyRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should filter by tenant ID', async () => {
      const otherTenantId = 'd47ac10b-58cc-4372-a567-0e02b2c3d492';
      const county = createMockCounty({
        name: 'Test County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      await db
        .insertInto('core.incident_counties')
        .values({
          tenantId: testTenantId,
          incidentId: testIncidentId,
          countyId: county.id.attributes.value,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await countyRepo.getByIncidentId(new UUID(testIncidentId), new UUID(otherTenantId));

      expect(result).toHaveLength(0);
    });

    it('should return counties with correct stateId', async () => {
      const county = createMockCounty({
        name: 'State Test County',
        fipsCounty: '001',
        fipsCode: '01001',
        stateId: new UUID(testStateId1),
      });

      await db
        .insertInto('lookup.counties')
        .values({
          id: county.id.attributes.value,
          stateId: testStateId1,
          fipsCounty: county.attributes.fipsCounty,
          fipsCode: county.attributes.fipsCode,
          name: county.attributes.name,
        })
        .execute();

      await db
        .insertInto('core.incident_counties')
        .values({
          tenantId: testTenantId,
          incidentId: testIncidentId,
          countyId: county.id.attributes.value,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await countyRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.stateId.attributes.value).toBe(testStateId1);
    });
  });
});
