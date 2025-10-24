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
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';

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
    perimeterRepo = new PgPerimeterRepo(db);

    // Get or create incident type
    let incidentType = await db
      .selectFrom('core.incident_type')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Wildfire')
      .executeTakeFirst();

    if (!incidentType) {
      incidentType = await db
        .insertInto('core.incident_type')
        .values({
          tenantId: testTenantId,
          value: 'Wildfire',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returning('id')
        .executeTakeFirst();
    }

    // Get or create incident status
    let incidentStatus = await db
      .selectFrom('core.incident_status')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('value', '=', 'Active')
      .executeTakeFirst();

    if (!incidentStatus) {
      incidentStatus = await db
        .insertInto('core.incident_status')
        .values({
          tenantId: testTenantId,
          value: 'Active',
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returning('id')
        .executeTakeFirst();
    }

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

      const perimeters = await perimeterRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(perimeters).toHaveLength(2);
      expect(perimeters[0].tenantId.attributes.value).toBe(testTenantId);
      expect(perimeters[0].incidentId.attributes.value).toBe(testIncidentId);
      expect(perimeters[0].active).toBe(true);
      expect(perimeters[0].affectedArea).toBe(1000.5);
      expect(perimeters[0].affectedAreaUnitOfMeasure).toBe('acres');
      expect(perimeters[1].active).toBe(false);
      expect(perimeters[1].geom).toBeNull();
    });

    it('should return empty array when no perimeters exist', async () => {
      const perimeters = await perimeterRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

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

      const perimeters = await perimeterRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(perimeters).toHaveLength(0);
    });
  });
});
