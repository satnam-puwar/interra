import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin, sql } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Agency } from '@domain/entities';
import type { AgencyAttributes } from '@domain/entities/agency';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgAgencyRepo } from './pg-agency-repo';

describe('PgAgencyRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let agencyRepo: PgAgencyRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<IncidentDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    agencyRepo = new PgAgencyRepo(db);
  });

  function createMockAgency(overrides?: Partial<AgencyAttributes>): Agency {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return Agency.create(
      {
        tenantId: tenantId,
        name: 'Test Agency',
        description: 'Test agency description',
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('getByTenantId', () => {
    it('should return all agencies for a tenant', async () => {
      const agency1 = createMockAgency({
        name: 'Fire Department',
        description: 'Primary fire response agency',
      });
      const agency2 = createMockAgency({
        name: 'Police Department',
        description: 'Law enforcement agency',
      });

      await db
        .insertInto('core.agencies')
        .values([
          {
            id: agency1.id.attributes.value,
            tenantId: testTenantId,
            name: agency1.attributes.name,
            description: agency1.attributes.description,
            createdBy: systemUserId,
            createdAt: agency1.createdAt,
            updatedBy: systemUserId,
            updatedAt: agency1.updatedAt,
          },
          {
            id: agency2.id.attributes.value,
            tenantId: testTenantId,
            name: agency2.attributes.name,
            description: agency2.attributes.description,
            createdBy: systemUserId,
            createdAt: agency2.createdAt,
            updatedBy: systemUserId,
            updatedAt: agency2.updatedAt,
          },
        ])
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);
      expect(result.every(agency => agency instanceof Agency)).toBe(true);

      result.forEach(agency => {
        expect(agency.attributes.tenantId.attributes.value).toBe(testTenantId);
      });

      const names = result.map(a => a.attributes.name);
      expect(names).toContain('Fire Department');
      expect(names).toContain('Police Department');
    });

    it('should return empty array when no agencies exist for tenant', async () => {
      const emptyTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d499';
      const result = await agencyRepo.getByTenantId(new UUID(emptyTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should exclude soft-deleted agencies', async () => {
      const activeAgency = createMockAgency({
        name: 'Active Agency',
      });

      const deletedAgency = createMockAgency({
        name: 'Deleted Agency',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: activeAgency.id.attributes.value,
          tenantId: testTenantId,
          name: activeAgency.attributes.name,
          description: activeAgency.attributes.description,
          createdBy: systemUserId,
          createdAt: activeAgency.createdAt,
          updatedBy: systemUserId,
          updatedAt: activeAgency.updatedAt,
        })
        .execute();

      await db
        .insertInto('core.agencies')
        .values({
          id: deletedAgency.id.attributes.value,
          tenantId: testTenantId,
          name: deletedAgency.attributes.name,
          description: deletedAgency.attributes.description,
          createdBy: systemUserId,
          createdAt: deletedAgency.createdAt,
          updatedBy: systemUserId,
          updatedAt: deletedAgency.updatedAt,
          deletedAt: new Date(),
        })
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('Active Agency');
    });

    it('should return agencies with null and non-null descriptions', async () => {
      const agencyWithDescription = createMockAgency({
        name: 'Agency With Description',
        description: 'This has a description',
      });

      const agencyWithoutDescription = createMockAgency({
        name: 'Agency Without Description',
        description: null,
      });

      await db
        .insertInto('core.agencies')
        .values([
          {
            id: agencyWithDescription.id.attributes.value,
            tenantId: testTenantId,
            name: agencyWithDescription.attributes.name,
            description: agencyWithDescription.attributes.description,
            createdBy: systemUserId,
            createdAt: agencyWithDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: agencyWithDescription.updatedAt,
          },
          {
            id: agencyWithoutDescription.id.attributes.value,
            tenantId: testTenantId,
            name: agencyWithoutDescription.attributes.name,
            description: agencyWithoutDescription.attributes.description,
            createdBy: systemUserId,
            createdAt: agencyWithoutDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: agencyWithoutDescription.updatedAt,
          },
        ])
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);

      const withDesc = result.find(a => a.attributes.name === 'Agency With Description');
      const withoutDesc = result.find(a => a.attributes.name === 'Agency Without Description');

      expect(withDesc?.attributes.description).toBe('This has a description');
      expect(withoutDesc?.attributes.description).toBeNull();
    });

    it('should not return agencies from other tenants', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

      const tenant1Agency = createMockAgency({
        name: 'Tenant 1 Agency',
        tenantId: new UUID(testTenantId),
      });

      const tenant2Agency = createMockAgency({
        name: 'Tenant 2 Agency',
        tenantId: new UUID(secondTenantId),
      });

      await db
        .insertInto('core.agencies')
        .values([
          {
            id: tenant1Agency.id.attributes.value,
            tenantId: testTenantId,
            name: tenant1Agency.attributes.name,
            description: tenant1Agency.attributes.description,
            createdBy: systemUserId,
            createdAt: tenant1Agency.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant1Agency.updatedAt,
          },
          {
            id: tenant2Agency.id.attributes.value,
            tenantId: secondTenantId,
            name: tenant2Agency.attributes.name,
            description: tenant2Agency.attributes.description,
            createdBy: systemUserId,
            createdAt: tenant2Agency.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant2Agency.updatedAt,
          },
        ])
        .execute();

      const tenant1Results = await agencyRepo.getByTenantId(new UUID(testTenantId));
      expect(tenant1Results).toHaveLength(1);
      expect(tenant1Results[0].attributes.name).toBe('Tenant 1 Agency');
      expect(tenant1Results[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      const tenant2Results = await agencyRepo.getByTenantId(new UUID(secondTenantId));
      expect(tenant2Results).toHaveLength(1);
      expect(tenant2Results[0].attributes.name).toBe('Tenant 2 Agency');
      expect(tenant2Results[0].attributes.tenantId.attributes.value).toBe(secondTenantId);
    });

    it('should return agencies ordered by name ascending', async () => {
      const agencyC = createMockAgency({ name: 'C Agency' });
      const agencyA = createMockAgency({ name: 'A Agency' });
      const agencyB = createMockAgency({ name: 'B Agency' });

      await db
        .insertInto('core.agencies')
        .values([
          {
            id: agencyC.id.attributes.value,
            tenantId: testTenantId,
            name: agencyC.attributes.name,
            description: agencyC.attributes.description,
            createdBy: systemUserId,
            createdAt: agencyC.createdAt,
            updatedBy: systemUserId,
            updatedAt: agencyC.updatedAt,
          },
          {
            id: agencyA.id.attributes.value,
            tenantId: testTenantId,
            name: agencyA.attributes.name,
            description: agencyA.attributes.description,
            createdBy: systemUserId,
            createdAt: agencyA.createdAt,
            updatedBy: systemUserId,
            updatedAt: agencyA.updatedAt,
          },
          {
            id: agencyB.id.attributes.value,
            tenantId: testTenantId,
            name: agencyB.attributes.name,
            description: agencyB.attributes.description,
            createdBy: systemUserId,
            createdAt: agencyB.createdAt,
            updatedBy: systemUserId,
            updatedAt: agencyB.updatedAt,
          },
        ])
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(3);
      expect(result[0].attributes.name).toBe('A Agency');
      expect(result[1].attributes.name).toBe('B Agency');
      expect(result[2].attributes.name).toBe('C Agency');
    });

    it('should return agencies with proper entity structure', async () => {
      const agency = createMockAgency({
        name: 'Structure Test Agency',
        description: 'Testing complete structure',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      const [returnedAgency] = result;

      expect(returnedAgency).toBeInstanceOf(Agency);
      expect(returnedAgency.id).toBeInstanceOf(UUID);
      expect(returnedAgency.createdAt).toBeInstanceOf(Date);
      expect(returnedAgency.updatedAt).toBeInstanceOf(Date);
      expect(returnedAgency.createdBy).toBeInstanceOf(UUID);
      expect(returnedAgency.updatedBy).toBeInstanceOf(UUID);

      expect(returnedAgency.attributes.name).toBe('Structure Test Agency');
      expect(returnedAgency.attributes.description).toBe('Testing complete structure');
      expect(returnedAgency.attributes.tenantId).toBeInstanceOf(UUID);
      expect(returnedAgency.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should handle agencies with special characters', async () => {
      const specialAgency = createMockAgency({
        name: 'Agency with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: specialAgency.id.attributes.value,
          tenantId: testTenantId,
          name: specialAgency.attributes.name,
          description: specialAgency.attributes.description,
          createdBy: systemUserId,
          createdAt: specialAgency.createdAt,
          updatedBy: systemUserId,
          updatedAt: specialAgency.updatedAt,
        })
        .execute();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('Agency with "quotes" & <tags>');
      expect(result[0].attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of agencies', async () => {
      const agencyPromises = Array(25)
        .fill(null)
        .map(async (_, index) => {
          const agency = createMockAgency({
            name: `Agency ${index + 1}`,
            description: `Description for agency ${index + 1}`,
          });

          await db
            .insertInto('core.agencies')
            .values({
              id: agency.id.attributes.value,
              tenantId: testTenantId,
              name: agency.attributes.name,
              description: agency.attributes.description,
              createdBy: systemUserId,
              createdAt: agency.createdAt,
              updatedBy: systemUserId,
              updatedAt: agency.updatedAt,
            })
            .execute();
        });

      await Promise.all(agencyPromises);

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(25);
      result.forEach(agency => {
        expect(agency.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(agency.attributes.name).toMatch(/^Agency \d+$/);
      });
    });

    it('should handle concurrent calls for same tenant', async () => {
      const agency = createMockAgency({
        name: 'Concurrent Test Agency',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      const [result1, result2, result3] = await Promise.all([
        agencyRepo.getByTenantId(new UUID(testTenantId)),
        agencyRepo.getByTenantId(new UUID(testTenantId)),
        agencyRepo.getByTenantId(new UUID(testTenantId)),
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

    it('should handle non-existent tenant ID gracefully', async () => {
      const nonExistentTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await agencyRepo.getByTenantId(new UUID(nonExistentTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct Agency entities from database data', async () => {
      const agency = createMockAgency({
        name: 'Reconstruction Test',
        description: 'Testing entity reconstruction',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      const rawData = await db
        .selectFrom('core.agencies')
        .where('id', '=', agency.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const result = await agencyRepo.getByTenantId(new UUID(testTenantId));
      const [foundAgency] = result;

      expect(foundAgency).toBeInstanceOf(Agency);
      expect(foundAgency.attributes.name).toBe('Reconstruction Test');
      expect(foundAgency.attributes.description).toBe('Testing entity reconstruction');
      expect(foundAgency.createdAt).toBeInstanceOf(Date);
      expect(foundAgency.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('getByIncidentId', () => {
    const testIncidentId = 'a47ac10b-58cc-4372-a567-0e02b2c3d491';
    const testStateId = 'f47ac10b-58cc-4372-a567-0e02b2c3d485';

    beforeEach(async () => {
      // Insert test state that incident will reference
      await db
        .insertInto('lookup.states')
        .values({
          id: testStateId,
          fipsState: '01',
          name: 'Alabama',
          geom: sql`ST_GeomFromText('MULTIPOLYGON EMPTY', 4326)`,
        })
        .execute();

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

    it('should return agencies associated with an incident', async () => {
      const agency1 = createMockAgency({
        name: 'Fire Department',
        description: 'Primary fire response',
      });

      const agency2 = createMockAgency({
        name: 'Police Department',
        description: 'Law enforcement',
      });

      await db
        .insertInto('core.agencies')
        .values([
          {
            id: agency1.id.attributes.value,
            tenantId: testTenantId,
            name: agency1.attributes.name,
            description: agency1.attributes.description,
            createdBy: systemUserId,
            createdAt: agency1.createdAt,
            updatedBy: systemUserId,
            updatedAt: agency1.updatedAt,
          },
          {
            id: agency2.id.attributes.value,
            tenantId: testTenantId,
            name: agency2.attributes.name,
            description: agency2.attributes.description,
            createdBy: systemUserId,
            createdAt: agency2.createdAt,
            updatedBy: systemUserId,
            updatedAt: agency2.updatedAt,
          },
        ])
        .execute();

      await db
        .insertInto('core.incident_agencies')
        .values([
          {
            tenantId: testTenantId,
            incidentId: testIncidentId,
            agencyId: agency1.id.attributes.value,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: testIncidentId,
            agencyId: agency2.id.attributes.value,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(2);
      expect(result[0].id).toBeInstanceOf(UUID);
      expect(result[0].tenantId).toBeInstanceOf(UUID);
      expect(result.map(a => a.name)).toContain('Fire Department');
      expect(result.map(a => a.name)).toContain('Police Department');
    });

    it('should return empty array when incident has no agencies', async () => {
      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should filter by tenant ID', async () => {
      const otherTenantId = 'd47ac10b-58cc-4372-a567-0e02b2c3d492';
      const agency = createMockAgency({
        name: 'Test Agency',
        description: 'Test description',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          incidentId: testIncidentId,
          agencyId: agency.id.attributes.value,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(otherTenantId),
      );

      expect(result).toHaveLength(0);
    });

    it('should return agencies with correct tenantId', async () => {
      const agency = createMockAgency({
        name: 'Tenant Test Agency',
        description: 'Testing tenant reference',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          incidentId: testIncidentId,
          agencyId: agency.id.attributes.value,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(1);
      expect(result[0].tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return only AgencyDetails, not full Agency entities', async () => {
      const agency = createMockAgency({
        name: 'Details Test Agency',
        description: 'Testing details structure',
      });

      await db
        .insertInto('core.agencies')
        .values({
          id: agency.id.attributes.value,
          tenantId: testTenantId,
          name: agency.attributes.name,
          description: agency.attributes.description,
          createdBy: systemUserId,
          createdAt: agency.createdAt,
          updatedBy: systemUserId,
          updatedAt: agency.updatedAt,
        })
        .execute();

      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          incidentId: testIncidentId,
          agencyId: agency.id.attributes.value,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('id');
      expect(result[0]).toHaveProperty('name');
      expect(result[0]).toHaveProperty('tenantId');
      expect(result[0]).not.toHaveProperty('description');
      expect(result[0]).not.toHaveProperty('createdAt');
    });

    it('should handle multiple agencies for same incident', async () => {
      const agencies = Array(5)
        .fill(null)
        .map((_, index) =>
          createMockAgency({
            name: `Agency ${index + 1}`,
            description: `Description ${index + 1}`,
          }),
        );

      for (const agency of agencies) {
        await db
          .insertInto('core.agencies')
          .values({
            id: agency.id.attributes.value,
            tenantId: testTenantId,
            name: agency.attributes.name,
            description: agency.attributes.description,
            createdBy: systemUserId,
            createdAt: agency.createdAt,
            updatedBy: systemUserId,
            updatedAt: agency.updatedAt,
          })
          .execute();

        await db
          .insertInto('core.incident_agencies')
          .values({
            tenantId: testTenantId,
            incidentId: testIncidentId,
            agencyId: agency.id.attributes.value,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          })
          .execute();
      }

      const result = await agencyRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(5);
      result.forEach(agency => {
        expect(agency.name).toMatch(/^Agency \d+$/);
      });
    });

    it('should handle non-existent incident ID', async () => {
      const nonExistentIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await agencyRepo.getByIncidentId(
        new UUID(nonExistentIncidentId),
        new UUID(testTenantId),
      );

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });
  });
});
