import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgPerimeterRepo } from './pg-perimeter-repo';
import type { Polygon } from 'geojson';

describe('PgPerimeterRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let perimeterRepo: PgPerimeterRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';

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
    perimeterRepo = new PgPerimeterRepo(db);

    // Get or create incident type
    let incidentType = await db
      .selectFrom('core.incident_type')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Wildfire')
      .executeTakeFirst();

    incidentType ??= await db
      .insertInto('core.incident_type')
      .values({
        tenantId: testTenantId,
        value: 'Wildfire',
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .returning('id')
      .executeTakeFirst();

    // Get or create incident status
    let incidentStatus = await db
      .selectFrom('core.incident_status')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Active')
      .executeTakeFirst();

    incidentStatus ??= await db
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
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();
    }
  });

  const mockPolygon: Polygon = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ],
    ],
  };

  describe('save', () => {
    it('should insert a new perimeter with all fields', async () => {
      const perimeterId = new UUID();
      const perimeterData = {
        tenantId: new UUID(testTenantId),
        incidentId: new UUID(testIncidentId),
        active: true,
        affectedArea: 2500.75,
        affectedAreaUnitOfMeasure: 'acres',
        geom: mockPolygon,
        name: 'Perimeter Alpha',
        description: 'Initial perimeter mapping',
      };

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeter = new perimeterClass(perimeterData, {
        id: perimeterId,
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      });

      const savedPerimeter = await perimeterRepo.save(perimeter);

      expect(savedPerimeter.id.attributes.value).toBe(perimeterId.attributes.value);
      expect(savedPerimeter.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(savedPerimeter.attributes.incidentId.attributes.value).toBe(testIncidentId);
      expect(savedPerimeter.active).toBe(true);
      expect(savedPerimeter.affectedArea).toBe(2500.75);
      expect(savedPerimeter.affectedAreaUnitOfMeasure).toBe('acres');
      expect(savedPerimeter.name).toBe('Perimeter Alpha');
      expect(savedPerimeter.description).toBe('Initial perimeter mapping');

      // Verify in database
      const dbPerimeter = await db
        .selectFrom('core.incident_perimeters')
        .where('id', '=', perimeterId.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbPerimeter).not.toBeNull();
      expect(dbPerimeter?.name).toBe('Perimeter Alpha');
      expect(dbPerimeter?.affectedArea).toBe(2500.75);
    });

    it('should insert a new perimeter with only required fields', async () => {
      const perimeterId = new UUID();
      const perimeterData = {
        tenantId: new UUID(testTenantId),
        incidentId: new UUID(testIncidentId),
        active: false,
      };

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeter = new perimeterClass(perimeterData, {
        id: perimeterId,
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      });

      const savedPerimeter = await perimeterRepo.save(perimeter);

      expect(savedPerimeter.id.attributes.value).toBe(perimeterId.attributes.value);
      expect(savedPerimeter.active).toBe(false);
      expect(savedPerimeter.affectedArea).toBeUndefined();
      expect(savedPerimeter.affectedAreaUnitOfMeasure).toBeUndefined();
      expect(savedPerimeter.geom).toBeUndefined();
      expect(savedPerimeter.name).toBeUndefined();
      expect(savedPerimeter.description).toBeUndefined();
    });

    it('should update an existing perimeter (upsert on conflict)', async () => {
      const perimeterId = new UUID();

      // First, insert a perimeter
      await db
        .insertInto('core.incident_perimeters')
        .values({
          id: perimeterId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: false,
          affectedArea: 1000,
          affectedAreaUnitOfMeasure: 'acres',
          geom: null,
          name: 'Original Name',
          description: 'Original Description',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Now update it via save (upsert)
      const updateData = {
        tenantId: new UUID(testTenantId),
        incidentId: new UUID(testIncidentId),
        active: true,
        affectedArea: 3000.5,
        affectedAreaUnitOfMeasure: 'hectares',
        geom: mockPolygon,
        name: 'Updated Name',
        description: 'Updated Description',
      };

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeter = new perimeterClass(updateData, {
        id: perimeterId,
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      });

      const savedPerimeter = await perimeterRepo.save(perimeter);

      expect(savedPerimeter.id.attributes.value).toBe(perimeterId.attributes.value);
      expect(savedPerimeter.active).toBe(true);
      expect(savedPerimeter.affectedArea).toBe(3000.5);
      expect(savedPerimeter.affectedAreaUnitOfMeasure).toBe('hectares');
      expect(savedPerimeter.name).toBe('Updated Name');
      expect(savedPerimeter.description).toBe('Updated Description');

      // Verify in database
      const dbPerimeter = await db
        .selectFrom('core.incident_perimeters')
        .where('id', '=', perimeterId.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbPerimeter?.name).toBe('Updated Name');
      expect(dbPerimeter?.affectedArea).toBe(3000.5);
      expect(dbPerimeter?.affectedAreaUnitOfMeasure).toBe('hectares');
    });

    it('should update updatedAt timestamp on conflict', async () => {
      const perimeterId = new UUID();

      // Insert initial perimeter
      const initialInsert = await db
        .insertInto('core.incident_perimeters')
        .values({
          id: perimeterId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 1000,
          affectedAreaUnitOfMeasure: 'acres',
          geom: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returningAll()
        .executeTakeFirst();

      const originalUpdatedAt = initialInsert?.updatedAt;

      // Wait a bit to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      // Update via save
      const updateData = {
        tenantId: new UUID(testTenantId),
        incidentId: new UUID(testIncidentId),
        active: false,
        affectedArea: 2000,
        affectedAreaUnitOfMeasure: 'acres',
      };

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeter = new perimeterClass(updateData, {
        id: perimeterId,
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      });

      const savedPerimeter = await perimeterRepo.save(perimeter);

      expect(savedPerimeter.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt!.getTime());
    });

    it('should handle saving perimeters with different unit of measures', async () => {
      const perimeterId1 = new UUID();
      const perimeterId2 = new UUID();

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeterAcres = new perimeterClass(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          active: true,
          affectedArea: 1000,
          affectedAreaUnitOfMeasure: 'acres',
        },
        {
          id: perimeterId1,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const perimeterHectares = new perimeterClass(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          active: true,
          affectedArea: 500,
          affectedAreaUnitOfMeasure: 'hectares',
        },
        {
          id: perimeterId2,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const saved1 = await perimeterRepo.save(perimeterAcres);
      const saved2 = await perimeterRepo.save(perimeterHectares);

      expect(saved1.affectedAreaUnitOfMeasure).toBe('acres');
      expect(saved2.affectedAreaUnitOfMeasure).toBe('hectares');
    });

    it('should update updatedBy field on upsert', async () => {
      const perimeterId = new UUID();
      const user1 = new UUID(systemUserId);
      const user2 = new UUID();

      // Insert with user1
      await db
        .insertInto('core.incident_perimeters')
        .values({
          id: perimeterId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 1000,
          affectedAreaUnitOfMeasure: 'acres',
          geom: null,
          createdBy: user1.attributes.value,
          updatedBy: user1.attributes.value,
        })
        .execute();

      // Update with user2
      const updateData = {
        tenantId: new UUID(testTenantId),
        incidentId: new UUID(testIncidentId),
        active: false,
        affectedArea: 2000,
        affectedAreaUnitOfMeasure: 'acres',
      };

      const { Perimeter: perimeterClass } = await import('@domain/entities');
      const perimeter = new perimeterClass(updateData, {
        id: perimeterId,
        createdBy: user1,
        updatedBy: user2,
      });

      const savedPerimeter = await perimeterRepo.save(perimeter);

      expect(savedPerimeter.updatedBy.attributes.value).toBe(user2.attributes.value);
      expect(savedPerimeter.createdBy.attributes.value).toBe(user1.attributes.value);
    });
  });

  describe('getByIncidentId', () => {
    it('should return all perimeters for an incident', async () => {
      const perimeter1Id = new UUID().attributes.value;
      const perimeter2Id = new UUID().attributes.value;

      await db
        .insertInto('core.incident_perimeters')
        .values([
          {
            id: perimeter1Id,
            tenantId: testTenantId,
            incidentId: testIncidentId,
            active: true,
            affectedArea: 1000.5,
            affectedAreaUnitOfMeasure: 'acres',
            geom: mockPolygon,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: perimeter2Id,
            tenantId: testTenantId,
            incidentId: testIncidentId,
            active: false,
            affectedArea: 500.25,
            affectedAreaUnitOfMeasure: 'hectares',
            geom: null,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();

      const perimeters = await perimeterRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(perimeters).toHaveLength(2);
      expect(perimeters[0].tenantId.attributes.value).toBe(testTenantId);
      expect(perimeters[0].incidentId.attributes.value).toBe(testIncidentId);
      expect(perimeters[0].active).toBe(true);
      expect(perimeters[0].affectedArea).toBe(1000.5);
      expect(perimeters[0].affectedAreaUnitOfMeasure).toBe('acres');
      expect(perimeters[1].active).toBe(false);
      expect(perimeters[1].attributes.geom).toBeUndefined();
    });

    it('should return empty array when no perimeters exist', async () => {
      const perimeters = await perimeterRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(perimeters).toHaveLength(0);
    });

    it('should not return soft-deleted perimeters', async () => {
      const perimeterId = new UUID().attributes.value;

      await db
        .insertInto('core.incident_perimeters')
        .values({
          id: perimeterId,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 1000,
          affectedAreaUnitOfMeasure: 'acres',
          geom: mockPolygon,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          deletedAt: new Date(),
        })
        .execute();

      const perimeters = await perimeterRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(perimeters).toHaveLength(0);
    });
  });
});
