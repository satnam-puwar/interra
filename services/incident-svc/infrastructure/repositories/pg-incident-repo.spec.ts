import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Incident } from '@domain/entities';
import type { IncidentAttributes } from '@domain/entities/incident';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgIncidentRepo } from './pg-incident-repo';

describe('PgIncidentRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let incidentRepo: PgIncidentRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  // Use seeded data IDs from migrations
  const systemUserId = 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d';
  const testTenantId = 'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f';
  let testIncidentTypeId: string;
  let testIncidentStatusId: string;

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
    incidentRepo = new PgIncidentRepo(db);

    // Query seeded data IDs from migrations
    const incidentType = await db
      .selectFrom('core.incident_type')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Wildfire')
      .executeTakeFirst();

    const incidentStatus = await db
      .selectFrom('core.incident_status')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Active')
      .executeTakeFirst();

    if (!incidentType || !incidentStatus) {
      throw new Error('Seeded test data not found in database');
    }

    testIncidentTypeId = incidentType.id;
    testIncidentStatusId = incidentStatus.id;
  });

  function createMockIncident(overrides?: Partial<IncidentAttributes>): Incident {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    const incidentTypeId = overrides?.incidentTypeId ?? new UUID(testIncidentTypeId);
    const incidentStatus = overrides?.incidentStatus ?? new UUID(testIncidentStatusId);

    return Incident.create(
      {
        tenantId,
        name: 'Test Incident',
        incidentTypeId,
        incidentStatus,
        state: '06',
        startedAt: new Date('2025-10-13T10:00:00.000Z'),
        isPublic: false,
        hasAttachments: false,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('save', () => {
    it('should save a new incident with required fields only', async () => {
      const incident = createMockIncident({
        name: 'Wildfire at Pine Forest',
        state: '06',
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.name).toBe('Wildfire at Pine Forest');
      expect(result.attributes.state).toBe('06');
      expect(result.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(result.attributes.isPublic).toBe(false);
      expect(result.attributes.hasAttachments).toBe(false);

      // Verify it was saved to database
      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident).not.toBeNull();
      expect(savedIncident?.name).toBe('Wildfire at Pine Forest');
    });

    it('should save incident with all optional fields', async () => {
      const workspaceId = new UUID();

      const incident = createMockIncident({
        name: 'Complex Incident',
        description: 'Detailed description',
        counties: ['06001', '06013'],
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
        endedAt: new Date('2025-10-13T12:30:00.000Z'),
        workspaceId,
        // Note: incidentCommandTeam and parentIncidentId omitted - they have FK constraints
        adminUnits: ['Unit-A', 'Unit-B'],
        locationDescription: 'North side of Pine Forest',
        isPublic: true,
        hasAttachments: true,
        hyperlinks: [{ url: 'https://example.com' }],
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.name).toBe('Complex Incident');
      expect(result.attributes.description).toBe('Detailed description');
      expect(result.attributes.counties).toEqual(['06001', '06013']);
      expect(result.attributes.workspaceId?.attributes.value).toBe(workspaceId.attributes.value);
      expect(result.attributes.isPublic).toBe(true);
      expect(result.attributes.hasAttachments).toBe(true);

      // Verify all fields saved to database
      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident).not.toBeNull();
      expect(savedIncident?.description).toBe('Detailed description');
      expect(savedIncident?.adminUnits).toEqual(['Unit-A', 'Unit-B']);
    });

    it('should save incident with undefined optional fields', async () => {
      const incident = createMockIncident();

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.description).toBeUndefined();
      expect(result.attributes.incidentSubTypeId).toBeUndefined();
      expect(result.attributes.counties).toBeUndefined();
      expect(result.attributes.endedAt).toBeUndefined();
      expect(result.attributes.geom).toBeUndefined();
    });

    it('should preserve dates correctly', async () => {
      const startedAt = new Date('2025-10-13T10:30:00.000Z');
      const endedAt = new Date('2025-10-13T15:45:00.000Z');

      const incident = createMockIncident({
        startedAt,
        endedAt,
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.startedAt.toISOString()).toBe(startedAt.toISOString());
      expect(result.attributes.endedAt?.toISOString()).toBe(endedAt.toISOString());
    });

    it('should save incident with special characters in name', async () => {
      const incident = createMockIncident({
        name: 'Incident with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.name).toBe('Incident with "quotes" & <tags>');
      expect(result.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should properly set created and updated metadata', async () => {
      const incident = createMockIncident();

      const result = await incidentRepo.save(incident);

      expect(result.createdBy.attributes.value).toBe(systemUserId);
      expect(result.updatedBy.attributes.value).toBe(systemUserId);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it('should generate a UUID for the incident', async () => {
      const incident = createMockIncident();

      const result = await incidentRepo.save(incident);

      expect(result.id).toBeInstanceOf(UUID);
      expect(result.id.attributes.value).toBeTruthy();
      expect(result.id.attributes.value).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('should save multiple incidents independently', async () => {
      const incident1 = createMockIncident({
        name: 'Incident 1',
      });

      const incident2 = createMockIncident({
        name: 'Incident 2',
      });

      const result1 = await incidentRepo.save(incident1);
      const result2 = await incidentRepo.save(incident2);

      expect(result1.id.attributes.value).not.toBe(result2.id.attributes.value);
      expect(result1.attributes.name).toBe('Incident 1');
      expect(result2.attributes.name).toBe('Incident 2');

      // Verify both exist in database
      const savedIncidents = await db
        .selectFrom('core.incidents')
        .where('id', 'in', [result1.id.attributes.value, result2.id.attributes.value])
        .selectAll()
        .execute();

      expect(savedIncidents).toHaveLength(2);
    });

    it('should handle counties array correctly', async () => {
      const incident = createMockIncident({
        counties: ['06001', '06013', '06075'],
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.counties).toEqual(['06001', '06013', '06075']);

      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident?.counties).toEqual(['06001', '06013', '06075']);
    });

    it('should handle adminUnits array correctly', async () => {
      const incident = createMockIncident({
        adminUnits: ['Unit-1', 'Unit-2', 'Unit-3'],
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.adminUnits).toEqual(['Unit-1', 'Unit-2', 'Unit-3']);
    });

    it('should handle JSONB hyperlinks correctly', async () => {
      const hyperlinks = [
        { url: 'https://example.com' },
        { url: 'https://test.com', description: 'Test link' },
      ];

      const incident = createMockIncident({
        hyperlinks,
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.hyperlinks).toEqual(hyperlinks);
    });

    it('should set isPublic to false by default', async () => {
      const incident = createMockIncident();

      const result = await incidentRepo.save(incident);

      expect(result.attributes.isPublic).toBe(false);
    });

    it('should set hasAttachments to false by default', async () => {
      const incident = createMockIncident();

      const result = await incidentRepo.save(incident);

      expect(result.attributes.hasAttachments).toBe(false);
    });

    it('should save incident for different tenants', async () => {
      const tenant1Id = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d480');
      const tenant2Id = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d483');

      // No need to insert second tenant since tenant_id has no FK constraint
      const incident1 = createMockIncident({
        tenantId: tenant1Id,
        name: 'Tenant 1 Incident',
      });

      const incident2 = createMockIncident({
        tenantId: tenant2Id,
        name: 'Tenant 2 Incident',
      });

      const result1 = await incidentRepo.save(incident1);
      const result2 = await incidentRepo.save(incident2);

      expect(result1.attributes.tenantId.attributes.value).toBe(tenant1Id.attributes.value);
      expect(result2.attributes.tenantId.attributes.value).toBe(tenant2Id.attributes.value);
    });
  });

  describe('reconstruction', () => {
    it('should properly reconstruct Incident entity from database data', async () => {
      const incident = createMockIncident({
        name: 'Reconstruction Test',
        description: 'Testing entity reconstruction',
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.name).toBe('Reconstruction Test');
      expect(result.attributes.description).toBe('Testing entity reconstruction');
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.id).toBeInstanceOf(UUID);
      expect(result.attributes.tenantId).toBeInstanceOf(UUID);
      expect(result.attributes.incidentTypeId).toBeInstanceOf(UUID);
      expect(result.attributes.incidentStatus).toBeInstanceOf(UUID);
    });
  });

  describe('branch coverage for optional UUID fields', () => {
    it('should save and reconstruct incident with incidentSubTypeId', async () => {
      const testIncidentSubTypeId = 'f47ac10b-58cc-4372-a567-0e02b2c3d490';

      // Insert incident sub type (required FK)
      await db
        .insertInto('core.incident_sub_type')
        .values({
          id: testIncidentSubTypeId,
          tenantId: testTenantId,
          value: 'Test Sub Type',
          incidentTypeId: testIncidentTypeId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .onConflict(oc => oc.column('id').doNothing())
        .execute();

      const incident = createMockIncident({
        name: 'Incident with SubType',
        incidentSubTypeId: new UUID(testIncidentSubTypeId),
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.incidentSubTypeId).toBeInstanceOf(UUID);
      expect(result.attributes.incidentSubTypeId?.attributes.value).toBe(testIncidentSubTypeId);

      // Verify it was saved to database
      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident?.incidentSubTypeId).toBe(testIncidentSubTypeId);
    });

    it('should save and reconstruct incident with incidentCommandTeam', async () => {
      const testCommandTeamId = 'f47ac10b-58cc-4372-a567-0e02b2c3d491';

      // Insert command team (required FK)
      await db
        .insertInto('core.command_teams')
        .values({
          id: testCommandTeamId,
          tenantId: testTenantId,
          name: 'Test Command Team',
          description: 'Test team description',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .onConflict(oc => oc.column('id').doNothing())
        .execute();

      const incident = createMockIncident({
        name: 'Incident with Command Team',
        incidentCommandTeam: new UUID(testCommandTeamId),
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.incidentCommandTeam).toBeInstanceOf(UUID);
      expect(result.attributes.incidentCommandTeam?.attributes.value).toBe(testCommandTeamId);

      // Verify it was saved to database
      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident?.incidentCommandTeam).toBe(testCommandTeamId);
    });

    it('should save and reconstruct incident with parentIncidentId', async () => {
      // First create a parent incident
      const parentIncident = createMockIncident({
        name: 'Parent Incident',
      });

      const savedParent = await incidentRepo.save(parentIncident);

      // Now create child incident with parentIncidentId
      const childIncident = createMockIncident({
        name: 'Child Incident',
        parentIncidentId: savedParent.id,
      });

      const result = await incidentRepo.save(childIncident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.parentIncidentId).toBeInstanceOf(UUID);
      expect(result.attributes.parentIncidentId?.attributes.value).toBe(
        savedParent.id.attributes.value,
      );

      // Verify it was saved to database
      const savedIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedIncident?.parentIncidentId).toBe(savedParent.id.attributes.value);
    });

    it('should save and reconstruct incident with all optional UUID fields set', async () => {
      const testIncidentSubTypeId = 'f47ac10b-58cc-4372-a567-0e02b2c3d492';
      const testCommandTeamId = 'f47ac10b-58cc-4372-a567-0e02b2c3d493';

      // Insert required reference data
      await db
        .insertInto('core.incident_sub_type')
        .values({
          id: testIncidentSubTypeId,
          tenantId: testTenantId,
          value: 'Test Sub Type 2',
          incidentTypeId: testIncidentTypeId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .onConflict(oc => oc.column('id').doNothing())
        .execute();

      await db
        .insertInto('core.command_teams')
        .values({
          id: testCommandTeamId,
          tenantId: testTenantId,
          name: 'Test Command Team 2',
          description: 'Test team description 2',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .onConflict(oc => oc.column('id').doNothing())
        .execute();

      // Create parent incident
      const parentIncident = createMockIncident({
        name: 'Parent Incident for Complete Test',
      });
      const savedParent = await incidentRepo.save(parentIncident);

      // Create incident with all optional UUID fields
      const workspaceId = new UUID();
      const incident = createMockIncident({
        name: 'Complete Incident',
        incidentSubTypeId: new UUID(testIncidentSubTypeId),
        workspaceId,
        incidentCommandTeam: new UUID(testCommandTeamId),
        parentIncidentId: savedParent.id,
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.incidentSubTypeId).toBeInstanceOf(UUID);
      expect(result.attributes.incidentSubTypeId?.attributes.value).toBe(testIncidentSubTypeId);
      expect(result.attributes.workspaceId).toBeInstanceOf(UUID);
      expect(result.attributes.workspaceId?.attributes.value).toBe(workspaceId.attributes.value);
      expect(result.attributes.incidentCommandTeam).toBeInstanceOf(UUID);
      expect(result.attributes.incidentCommandTeam?.attributes.value).toBe(testCommandTeamId);
      expect(result.attributes.parentIncidentId).toBeInstanceOf(UUID);
      expect(result.attributes.parentIncidentId?.attributes.value).toBe(
        savedParent.id.attributes.value,
      );
    });
  });

  describe('getIncidentDetails', () => {
    it('should get incident details with all related data', async () => {
      // Query seeded data
      const californiaState = await db
        .selectFrom('lookup.states')
        .select('id')
        .where('fipsState', '=', '06')
        .executeTakeFirst();

      if (!californiaState) {
        throw new Error('California state not found');
      }

      const counties = await db
        .selectFrom('lookup.counties')
        .select(['id', 'fipsCode', 'name'])
        .where('stateId', '=', californiaState.id)
        .limit(2)
        .execute();

      if (counties.length < 2) {
        throw new Error('Not enough California counties found');
      }

      const [county1, county2] = counties;

      const fireAgency = await db
        .selectFrom('core.agencies')
        .select('id')
        .where('tenantId', '=', testTenantId)
        .where('name', '=', 'Fire Department District 1')
        .executeTakeFirst();

      const lightningCause = await db
        .selectFrom('core.cause_of_fire')
        .select('id')
        .where('tenantId', '=', testTenantId)
        .where('value', '=', 'Lightning')
        .executeTakeFirst();

      const commandTeam = await db
        .insertInto('core.command_teams')
        .values({
          tenantId: testTenantId,
          name: 'Incident Command Team Alpha',
          description: 'Primary command team',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returning('id')
        .executeTakeFirst();

      if (!fireAgency || !lightningCause || !commandTeam) {
        throw new Error('Required seeded data not found');
      }

      // Create incident with all relationships
      const incident = createMockIncident({
        name: 'Major Wildfire Event',
        description: 'Large wildfire affecting multiple counties',
        state: '06',
        counties: [county1.fipsCode, county2.fipsCode],
        incidentCommandTeam: new UUID(commandTeam.id),
        locationDescription: 'Southern California region',
        geom: {
          type: 'Point',
          coordinates: [-118.2437, 34.0522],
        },
      });

      const savedIncident = await incidentRepo.save(incident);

      // Insert county relationships
      await db
        .insertInto('core.incident_counties')
        .values([
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            countyId: county1.id,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            countyId: county2.id,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      // Insert agency relationship
      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          agencyId: fireAgency.id,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Insert wildfire metadata
      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          cause: lightningCause.id,
          acresBurned: 5000,
          fuelType: 'Mixed brush and timber',
          containmentPercentage: 35,
          expectedFullContainmentDate: new Date('2025-10-20T12:00:00.000Z'),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Insert perimeters
      await db
        .insertInto('core.incident_perimeters')
        .values([
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            active: true,
            affectedArea: 5000,
            affectedAreaUnitOfMeasure: 'acres',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            active: false,
            affectedArea: 3000,
            affectedAreaUnitOfMeasure: 'acres',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      // Get incident details
      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.incident).not.toBeNull();
      expect(result.incident?.attributes.name).toBe('Major Wildfire Event');
      expect(result.incident?.attributes.description).toBe(
        'Large wildfire affecting multiple counties',
      );
      expect(result?.countyDetails).toHaveLength(2);
      expect(result?.countyDetails[0].stateId).toBe(californiaState.id);
      expect(result?.agencyDetails).toHaveLength(1);
      expect(result?.agencyDetails[0].name).toBe('Fire Department District 1');
      expect(result?.commandTeamDetails).not.toBeNull();
      expect(result?.commandTeamDetails?.name).toBe('Incident Command Team Alpha');
      expect(result?.wildfireMetadata).not.toBeNull();
      expect(result?.wildfireMetadata?.acresBurned).toBe(5000);
      // containmentPercentage comes back as string from DECIMAL field
      expect(Number(result?.wildfireMetadata?.containmentPercentage)).toBe(35);
      expect(result?.perimeters).toHaveLength(2);
      expect(result?.perimeters.filter(p => p.active)).toHaveLength(1);
    });

    it('should get incident details with minimal data', async () => {
      const incident = createMockIncident({
        name: 'Simple Incident',
        state: '06',
      });

      const savedIncident = await incidentRepo.save(incident);
      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.incident).not.toBeNull();
      expect(result.incident?.attributes.name).toBe('Simple Incident');
      expect(result.countyDetails).toHaveLength(0);
      expect(result?.agencyDetails).toHaveLength(0);
      expect(result?.commandTeamDetails).toBeNull();
      expect(result?.wildfireMetadata).toBeNull();
      expect(result?.perimeters).toHaveLength(0);
    });

    it('should throw NotFoundError when incident does not exist', async () => {
      const nonExistentId = new UUID();

      await expect(
        incidentRepo.getIncidentDetails(nonExistentId, new UUID(testTenantId)),
      ).rejects.toThrow('Incident with id');
    });

    it('should return null command team when not set', async () => {
      const incident = createMockIncident({
        name: 'Incident Without Command Team',
      });

      const savedIncident = await incidentRepo.save(incident);
      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.commandTeamDetails).toBeNull();
    });

    it('should return multiple perimeters when present', async () => {
      const incident = createMockIncident({
        name: 'Incident With Multiple Perimeters',
      });

      const savedIncident = await incidentRepo.save(incident);

      // Insert 3 perimeters
      await db
        .insertInto('core.incident_perimeters')
        .values([
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            active: true,
            affectedArea: 1000,
            affectedAreaUnitOfMeasure: 'acres',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            active: false,
            affectedArea: 800,
            affectedAreaUnitOfMeasure: 'acres',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            tenantId: testTenantId,
            incidentId: savedIncident.id.attributes.value,
            active: false,
            affectedArea: 500,
            affectedAreaUnitOfMeasure: 'acres',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.perimeters).toHaveLength(3);
      expect(result?.perimeters[0].affectedArea).toBe(1000);
      expect(result?.perimeters[1].affectedArea).toBe(800);
      expect(result?.perimeters[2].affectedArea).toBe(500);
    });

    it('should handle wildfire metadata with null expectedFullContainmentDate', async () => {
      const lightningCause = await db
        .selectFrom('core.cause_of_fire')
        .select('id')
        .where('tenantId', '=', testTenantId)
        .where('value', '=', 'Lightning')
        .executeTakeFirst();

      if (!lightningCause) {
        throw new Error('Lightning cause not found');
      }

      const incident = createMockIncident({
        name: 'Wildfire Without Containment Date',
      });

      const savedIncident = await incidentRepo.save(incident);

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          cause: lightningCause.id,
          acresBurned: 2000,
          fuelType: 'Grassland',
          containmentPercentage: 10,
          expectedFullContainmentDate: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.wildfireMetadata).not.toBeNull();
      expect(result.wildfireMetadata?.expectedFullContainmentDate).toBeNull();
    });

    it('should filter by tenant ID correctly', async () => {
      const otherTenantId = 'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4a';

      // Query incident type and status for other tenant
      const otherIncidentType = await db
        .selectFrom('core.incident_type')
        .select('id')
        .where('tenantId', '=', otherTenantId)
        .where('value', '=', 'Vehicle Accident')
        .executeTakeFirst();

      const otherIncidentStatus = await db
        .selectFrom('core.incident_status')
        .select('id')
        .where('tenantId', '=', otherTenantId)
        .where('value', '=', 'Active')
        .executeTakeFirst();

      if (!otherIncidentType || !otherIncidentStatus) {
        throw new Error('Other tenant data not found');
      }

      // Create incident for other tenant
      const otherIncident = Incident.create(
        {
          tenantId: new UUID(otherTenantId),
          name: 'Other Tenant Incident',
          incidentTypeId: new UUID(otherIncidentType.id),
          incidentStatus: new UUID(otherIncidentStatus.id),
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
        },
        new UUID(systemUserId),
        new UUID(systemUserId),
      );

      const savedOtherIncident = await incidentRepo.save(otherIncident);

      // Create incident for test tenant
      const testIncident = createMockIncident({
        name: 'Test Tenant Incident',
      });

      const savedTestIncident = await incidentRepo.save(testIncident);

      // Get details for test tenant incident
      const result = await incidentRepo.getIncidentDetails(
        savedTestIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.incident).not.toBeNull();
      expect(result.incident?.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(result.incident?.attributes.name).toBe('Test Tenant Incident');

      // Verify other tenant incident exists but is separate
      const otherResult = await incidentRepo.getIncidentDetails(
        savedOtherIncident.id,
        new UUID(otherTenantId),
      );
      expect(otherResult).not.toBeNull();
      expect(otherResult.incident).not.toBeNull();
      expect(otherResult.incident?.attributes.tenantId.attributes.value).toBe(otherTenantId);
    });

    it('should return correct county state IDs', async () => {
      const californiaState = await db
        .selectFrom('lookup.states')
        .select('id')
        .where('fipsState', '=', '06')
        .executeTakeFirst();

      const losAngelesCounty = await db
        .selectFrom('lookup.counties')
        .select(['id', 'fipsCode'])
        .where('fipsCode', '=', '06037')
        .executeTakeFirst();

      if (!californiaState || !losAngelesCounty) {
        throw new Error('California state or LA county not found');
      }

      const incident = createMockIncident({
        name: 'County State Test',
        counties: [losAngelesCounty.fipsCode],
      });

      const savedIncident = await incidentRepo.save(incident);

      await db
        .insertInto('core.incident_counties')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          countyId: losAngelesCounty.id,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.countyDetails).toHaveLength(1);
      expect(result?.countyDetails[0].stateId).toBe(californiaState.id);
    });

    it('should return empty arrays for collections when no related entities exist', async () => {
      const incident = createMockIncident({
        name: 'Empty Collections Test',
      });

      const savedIncident = await incidentRepo.save(incident);
      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.countyDetails).toEqual([]);
      expect(result.agencyDetails).toEqual([]);
      expect(result.perimeters).toEqual([]);
    });

    it('should include all wildfire metadata fields', async () => {
      const lightningCause = await db
        .selectFrom('core.cause_of_fire')
        .select('id')
        .where('tenantId', '=', testTenantId)
        .where('value', '=', 'Lightning')
        .executeTakeFirst();

      if (!lightningCause) {
        throw new Error('Lightning cause not found');
      }

      const incident = createMockIncident({
        name: 'Complete Wildfire Metadata Test',
      });

      const savedIncident = await incidentRepo.save(incident);

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          cause: lightningCause.id,
          acresBurned: 12500,
          fuelType: 'Dense forest',
          containmentPercentage: 75,
          expectedFullContainmentDate: new Date('2025-10-25T18:00:00.000Z'),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.wildfireMetadata).not.toBeNull();
      expect(result?.wildfireMetadata?.cause).toBe(lightningCause.id);
      expect(result?.wildfireMetadata?.acresBurned).toBe(12500);
      expect(result?.wildfireMetadata?.fuelType).toBe('Dense forest');
      // containmentPercentage comes back as string from DECIMAL field
      expect(Number(result?.wildfireMetadata?.containmentPercentage)).toBe(75);
      expect(result?.wildfireMetadata?.expectedFullContainmentDate).toBeInstanceOf(Date);
    });

    it('should include all perimeter fields', async () => {
      const incident = createMockIncident({
        name: 'Complete Perimeter Fields Test',
      });

      const savedIncident = await incidentRepo.save(incident);

      await db
        .insertInto('core.incident_perimeters')
        .values({
          tenantId: testTenantId,
          incidentId: savedIncident.id.attributes.value,
          active: true,
          affectedArea: 7500,
          affectedAreaUnitOfMeasure: 'hectares',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const result = await incidentRepo.getIncidentDetails(
        savedIncident.id,
        new UUID(testTenantId),
      );

      expect(result).not.toBeNull();
      expect(result.perimeters).toHaveLength(1);
      expect(result?.perimeters[0].incidentId).toBe(savedIncident.id.attributes.value);
      expect(result?.perimeters[0].active).toBe(true);
      expect(result?.perimeters[0].affectedArea).toBe(7500);
      expect(result?.perimeters[0].affectedAreaUnitOfMeasure).toBe('hectares');
      expect(result?.perimeters[0].createdAt).toBeInstanceOf(Date);
      expect(result?.perimeters[0].updatedAt).toBeInstanceOf(Date);
    });
  });
});
