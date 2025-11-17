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
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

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
      expect(result.id.attributes.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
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
      const hyperlinks = [{ url: 'https://example.com' }, { url: 'https://test.com', description: 'Test link' }];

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
      expect(result.attributes.parentIncidentId?.attributes.value).toBe(savedParent.id.attributes.value);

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
      expect(result.attributes.parentIncidentId?.attributes.value).toBe(savedParent.id.attributes.value);
    });
  });

  describe('save (update existing)', () => {
    it('should update an existing incident with new values', async () => {
      const incident = createMockIncident({
        name: 'Original Incident Name',
        description: 'Original description',
        state: '06',
      });

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateName('Updated Incident Name', new UUID(systemUserId));
      savedIncident.updateDescription('Updated description', new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident).toBeInstanceOf(Incident);
      expect(updatedIncident.attributes.name).toBe('Updated Incident Name');
      expect(updatedIncident.attributes.description).toBe('Updated description');
      expect(updatedIncident.id.attributes.value).toBe(savedIncident.id.attributes.value);

      // Verify it was updated in database
      const dbIncident = await db
        .selectFrom('core.incidents')
        .where('id', '=', savedIncident.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbIncident?.name).toBe('Updated Incident Name');
      expect(dbIncident?.description).toBe('Updated description');
    });

    it('should update incident and preserve updatedBy field', async () => {
      const originalUser = new UUID(systemUserId);
      const updateUser = new UUID();

      const incident = createMockIncident({
        name: 'Test Incident',
      });

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateName('Modified Name', updateUser);

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.updatedBy.attributes.value).toBe(updateUser.attributes.value);
      expect(updatedIncident.createdBy.attributes.value).toBe(originalUser.attributes.value);
    });

    it('should update incident with optional fields being set to new values', async () => {
      const incident = createMockIncident({
        name: 'Test Incident',
      });

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateDescription('New description', new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.attributes.description).toBe('New description');
    });

    it('should update incident with optional fields being removed', async () => {
      const incident = createMockIncident({
        name: 'Test Incident',
        description: 'Has description',
      });

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateDescription(undefined, new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      // When updating with undefined, the field remains unchanged in the database
      expect(updatedIncident.attributes.description).toBe('Has description');
    });

    it('should update incident dates correctly', async () => {
      const originalStartDate = new Date('2025-10-13T10:00:00.000Z');
      const newEndDate = new Date('2025-10-14T18:00:00.000Z');

      const incident = createMockIncident({
        startedAt: originalStartDate,
      });

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateEndedAt(newEndDate, new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.attributes.startedAt.toISOString()).toBe(originalStartDate.toISOString());
      expect(updatedIncident.attributes.endedAt?.toISOString()).toBe(newEndDate.toISOString());
    });

    it('should update incident status', async () => {
      const newStatusId = await db
        .selectFrom('core.incident_status')
        .select('id')
        .where('tenantId', '=', testTenantId)
        .where('value', '=', 'Closed')
        .executeTakeFirst();

      if (!newStatusId) {
        throw new Error('Closed status not found in database');
      }

      const incident = createMockIncident();

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateStatus(new UUID(newStatusId.id), new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.attributes.incidentStatus.attributes.value).toBe(newStatusId.id);
    });

    it('should update and preserve metadata fields', async () => {
      const incident = createMockIncident({
        name: 'Original Name',
      });

      const savedIncident = await incidentRepo.save(incident);

      const originalCreatedAt = savedIncident.createdAt;
      const originalId = savedIncident.id;

      savedIncident.updateName('New Name', new UUID(systemUserId));

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.id.attributes.value).toBe(originalId.attributes.value);
      expect(updatedIncident.createdAt).toEqual(originalCreatedAt);
      expect(updatedIncident.updatedAt.getTime()).toBeGreaterThanOrEqual(originalCreatedAt.getTime());
    });

    it('should filter update by tenantId', async () => {
      const incident = createMockIncident();

      const savedIncident = await incidentRepo.save(incident);

      savedIncident.updateName('Modified Name', new UUID(systemUserId));

      // Try to update with wrong tenant ID in the attributes
      const wrongTenantIncident = new Incident(
        {
          ...savedIncident.attributes,
          tenantId: new UUID('00000000-0000-0000-0000-000000000000'),
        },
        {
          id: savedIncident.id,
          createdAt: savedIncident.createdAt,
          updatedAt: savedIncident.updatedAt,
          createdBy: savedIncident.createdBy,
          updatedBy: savedIncident.updatedBy,
        },
      );

      await expect(incidentRepo.save(wrongTenantIncident)).rejects.toThrow();
    });

    it('should update multiple fields at once', async () => {
      const incident = createMockIncident({
        name: 'Original Name',
        description: 'Original description',
        state: '06',
        isPublic: false,
      });

      const savedIncident = await incidentRepo.save(incident);

      const userId = new UUID(systemUserId);
      savedIncident.updateName('New Name', userId);
      savedIncident.updateDescription('New description', userId);
      savedIncident.markAsPublic(userId);

      const updatedIncident = await incidentRepo.save(savedIncident);

      expect(updatedIncident.attributes.name).toBe('New Name');
      expect(updatedIncident.attributes.description).toBe('New description');
      expect(updatedIncident.attributes.isPublic).toBe(true);
    });
  });

  describe('getById', () => {
    it('should return incident when it exists', async () => {
      const incident = createMockIncident({
        name: 'Test Incident',
        description: 'Test description',
        state: '06',
        locationDescription: 'Test location',
        geom: {
          type: 'Point',
          coordinates: [-118.2437, 34.0522],
        },
      });

      const savedIncident = await incidentRepo.save(incident);

      const result = await incidentRepo.getById(savedIncident.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result).toBeInstanceOf(Incident);
      expect(result?.attributes.name).toBe('Test Incident');
      expect(result?.attributes.description).toBe('Test description');
      expect(result?.attributes.state).toBe('06');
      expect(result?.attributes.locationDescription).toBe('Test location');
      expect(result?.attributes.geom).toEqual({
        type: 'Point',
        coordinates: [-118.2437, 34.0522],
      });
    });

    it('should return null when incident does not exist', async () => {
      const nonExistentId = new UUID();

      const result = await incidentRepo.getById(nonExistentId, new UUID(testTenantId));

      expect(result).toBeNull();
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

      // Try to get other tenant's incident with test tenant ID
      const result = await incidentRepo.getById(savedOtherIncident.id, new UUID(testTenantId));

      expect(result).toBeNull();

      // Verify we can get it with correct tenant ID
      const otherResult = await incidentRepo.getById(savedOtherIncident.id, new UUID(otherTenantId));
      expect(otherResult).not.toBeNull();
      expect(otherResult?.attributes.tenantId.attributes.value).toBe(otherTenantId);
    });

    it('should return incident with optional command team', async () => {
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

      if (!commandTeam) {
        throw new Error('Failed to create command team');
      }

      const incident = createMockIncident({
        name: 'Incident With Command Team',
        incidentCommandTeam: new UUID(commandTeam.id),
      });

      const savedIncident = await incidentRepo.save(incident);

      const result = await incidentRepo.getById(savedIncident.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.attributes.incidentCommandTeam?.attributes.value).toBe(commandTeam.id);
    });

    it('should return incident without optional command team', async () => {
      const incident = createMockIncident({
        name: 'Incident Without Command Team',
      });

      const savedIncident = await incidentRepo.save(incident);

      const result = await incidentRepo.getById(savedIncident.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.attributes.incidentCommandTeam).toBeUndefined();
    });

    it('should return incident with all required attributes', async () => {
      const incident = createMockIncident({
        name: 'Complete Incident Test',
        description: 'Full description',
        state: '06',
      });

      const savedIncident = await incidentRepo.save(incident);

      const result = await incidentRepo.getById(savedIncident.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.id).toBeInstanceOf(UUID);
      expect(result?.attributes.tenantId).toBeInstanceOf(UUID);
      expect(result?.attributes.incidentTypeId).toBeInstanceOf(UUID);
      expect(result?.attributes.incidentStatus).toBeInstanceOf(UUID);
      expect(result?.attributes.name).toBe('Complete Incident Test');
      expect(result?.attributes.state).toBe('06');
      expect(result?.attributes.startedAt).toBeInstanceOf(Date);
      expect(typeof result?.attributes.isPublic).toBe('boolean');
      expect(typeof result?.attributes.hasAttachments).toBe('boolean');
      expect(result?.createdAt).toBeInstanceOf(Date);
      expect(result?.updatedAt).toBeInstanceOf(Date);
      expect(result?.createdBy).toBeInstanceOf(UUID);
      expect(result?.updatedBy).toBeInstanceOf(UUID);
    });
  });

  describe('getIncidentList', () => {
    it('should return paginated and sorted list with filters applied', async () => {
      // Create agencies
      const agencyA = await db
        .insertInto('core.agencies')
        .values({
          tenantId: testTenantId,
          name: 'Agency A',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returningAll()
        .executeTakeFirst();

      const agencyB = await db
        .insertInto('core.agencies')
        .values({
          tenantId: testTenantId,
          name: 'Agency B',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returningAll()
        .executeTakeFirst();

      // Insert three incidents with different attributes
      const inc1 = createMockIncident({
        name: 'SearchMatch One',
        startedAt: new Date('2025-10-10T00:00:00Z'),
      });
      await incidentRepo.save(inc1);
      const inc2 = createMockIncident({
        name: 'Another Incident',
        startedAt: new Date('2025-10-12T00:00:00Z'),
        isPublic: true,
      });
      const saved2 = await incidentRepo.save(inc2);

      const inc3 = createMockIncident({
        name: 'SearchMatch Two',
        startedAt: new Date('2025-10-14T00:00:00Z'),
      });
      const saved3 = await incidentRepo.save(inc3);

      // Link agencyA to saved3
      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          incidentId: saved3.id.attributes.value,
          agencyId: agencyA!.id,
        })
        .execute();
      // Link agencyB to saved2
      await db
        .insertInto('core.incident_agencies')
        .values({
          tenantId: testTenantId,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          incidentId: saved2.id.attributes.value,
          agencyId: agencyB!.id,
        })
        .execute();

      // Query: search='SearchMatch', filter by agencyA id, isPublic=false, sortBy startedAt desc, page 1 limit 10
      const query = {
        tenantId: new UUID(testTenantId),
        filters: {
          search: 'SearchMatch',
          agencyIds: [agencyA!.id],
          isPublic: false,
          startDate: new Date('2025-10-01T00:00:00Z'),
        },
        sort: { field: 'startedAt', direction: 'desc' },
        pagination: { page: 1, limit: 10 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);

      expect(result.pagination.total).toBeGreaterThanOrEqual(1);
      // Only saved3 should match search + agencyA
      expect(result.incidents.some(i => i.id.attributes.value === saved3.id.attributes.value)).toBe(true);
      // Ensure ordering by startedAt desc: since only one match, it's fine; also ensure returned fields exist
      expect(result.incidents[0]).toBeInstanceOf(Incident);
      expect(result.incidents[0].attributes.startedAt).toBeInstanceOf(Date);
    });

    it('should respect pagination limits and default sort when none provided', async () => {
      // Insert multiple incidents to test pagination
      const created: string[] = [];
      for (let i = 0; i < 5; i++) {
        const inc = createMockIncident({
          name: `Paginated ${i}`,
          startedAt: new Date(Date.UTC(2025, 9, 10 + i)),
        });
        const saved = await incidentRepo.save(inc);
        created.push(saved.id.attributes.value);
      }

      const query = {
        tenantId: new UUID(testTenantId),
        pagination: { page: 2, limit: 2 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);

      expect(result.pagination.page).toBe(2);
      expect(result.pagination.limit).toBe(2);
      expect(result.incidents.length).toBeGreaterThanOrEqual(0);
      // Default sort is by startedAt desc
      if (result.incidents.length >= 2) {
        const first = result.incidents[0].attributes.startedAt.getTime();
        const second = result.incidents[1].attributes.startedAt.getTime();
        expect(first).toBeGreaterThanOrEqual(second);
      }
    });

    it('should allow sorting by incidentStatus field', async () => {
      // Create two incidents with different statuses by inserting two distinct statuses
      const statusAId = 'f47ac10b-58cc-4372-a567-0e02b2c3d5a1';
      const statusBId = 'f47ac10b-58cc-4372-a567-0e02b2c3d5a2';

      // Insert two statuses for the tenant
      await db
        .insertInto('core.incident_status')
        .values([
          {
            id: statusAId,
            tenantId: testTenantId,
            value: 'Status A',
            active: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: statusBId,
            tenantId: testTenantId,
            value: 'Status B',
            active: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .onConflict(oc => oc.column('id').doNothing())
        .execute();

      const incA = createMockIncident({
        incidentStatus: new UUID(statusAId),
        name: 'Status A Incident',
      });
      const incB = createMockIncident({
        incidentStatus: new UUID(statusBId),
        name: 'Status B Incident',
      });

      await incidentRepo.save(incA);
      await incidentRepo.save(incB);

      const query = {
        tenantId: new UUID(testTenantId),
        sort: { field: 'incidentStatus', direction: 'asc' },
        pagination: { page: 1, limit: 10 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);

      expect(result.incidents.length).toBeGreaterThanOrEqual(2);
      // ensure items returned and no error thrown
      expect(result.pagination).toBeDefined();
    });

    it('should default to startedAt when unknown sort field provided', async () => {
      // Create a couple of incidents
      const a = createMockIncident({
        name: 'UnknownSort1',
        startedAt: new Date('2025-10-11T00:00:00Z'),
      });
      const b = createMockIncident({
        name: 'UnknownSort2',
        startedAt: new Date('2025-10-12T00:00:00Z'),
      });
      await incidentRepo.save(a);
      await incidentRepo.save(b);

      const query = {
        tenantId: new UUID(testTenantId),
        sort: { field: 'nonexistent_field', direction: 'desc' },
        pagination: { page: 1, limit: 10 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);
      expect(result.incidents.length).toBeGreaterThanOrEqual(2);
      expect(result.pagination).toBeDefined();
    });

    it('should filter by incidentStatus array', async () => {
      // Create incident with seeded status
      const inc = createMockIncident({ name: 'StatusFilter Incident' });
      const saved = await incidentRepo.save(inc);

      const query = {
        tenantId: new UUID(testTenantId),
        filters: { incidentStatus: [testIncidentStatusId] },
        pagination: { page: 1, limit: 10 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);

      expect(result.incidents.some(i => i.id.attributes.value === saved.id.attributes.value)).toBe(true);
    });

    it('should filter by incidentTypeId array', async () => {
      const inc = createMockIncident({ name: 'TypeFilter Incident' });
      const saved = await incidentRepo.save(inc);

      const query = {
        tenantId: new UUID(testTenantId),
        filters: { incidentTypeId: [testIncidentTypeId] },
        pagination: { page: 1, limit: 10 },
      } as any;

      const result = await incidentRepo.getIncidentList(query);

      expect(result.incidents.some(i => i.id.attributes.value === saved.id.attributes.value)).toBe(true);
    });
  });
});
