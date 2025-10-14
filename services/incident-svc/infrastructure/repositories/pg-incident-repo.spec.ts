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

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testIncidentTypeId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';
  const testIncidentStatusId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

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

    // Insert required reference data for foreign key constraints
    // Note: tenant_id, created_by, and updated_by don't have FK constraints, so any UUID works

    // Insert incident type (required FK)
    await db
      .insertInto('core.incident_type')
      .values({
        id: testIncidentTypeId,
        tenantId: testTenantId,
        value: 'Test Incident Type',
        description: 'Test Description',
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .onConflict(oc => oc.column('id').doNothing())
      .execute();

    // Insert incident status (required FK)
    await db
      .insertInto('core.incident_status')
      .values({
        id: testIncidentStatusId,
        tenantId: testTenantId,
        value: 'Test Status',
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .onConflict(oc => oc.column('id').doNothing())
      .execute();
  });

  function createMockIncident(overrides?: Partial<IncidentAttributes>): Incident {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    const incidentTypeId = overrides?.incidentTypeId ?? new UUID(testIncidentTypeId);
    const incidentStatus = overrides?.incidentStatus ?? new UUID(testIncidentStatusId);

    return Incident.create(
      {
        tenantId,
        name: 'Test Incident',
        description: 'Test incident description',
        incidentTypeId,
        incidentSubTypeId: null,
        incidentStatus,
        state: '06',
        counties: null,
        startedAt: new Date('2025-10-13T10:00:00.000Z'),
        endedAt: null,
        workspaceId: null,
        incidentCommandTeam: null,
        adminUnits: null,
        locationDescription: null,
        geom: null,
        isPublic: false,
        hasAttachments: false,
        parentIncidentId: null,
        hyperlinks: null,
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

    it('should save incident with null optional fields', async () => {
      const incident = createMockIncident({
        description: null,
        incidentSubTypeId: null,
        counties: null,
        endedAt: null,
        workspaceId: null,
        incidentCommandTeam: null,
        adminUnits: null,
        locationDescription: null,
        geom: null,
        parentIncidentId: null,
        hyperlinks: null,
      });

      const result = await incidentRepo.save(incident);

      expect(result).toBeInstanceOf(Incident);
      expect(result.attributes.description).toBeNull();
      expect(result.attributes.incidentSubTypeId).toBeNull();
      expect(result.attributes.counties).toBeNull();
      expect(result.attributes.endedAt).toBeNull();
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
      const incident = createMockIncident({
        isPublic: false,
      });

      const result = await incidentRepo.save(incident);

      expect(result.attributes.isPublic).toBe(false);
    });

    it('should set hasAttachments to false by default', async () => {
      const incident = createMockIncident({
        hasAttachments: false,
      });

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
});
