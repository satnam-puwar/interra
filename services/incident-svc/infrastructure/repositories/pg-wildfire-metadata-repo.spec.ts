import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgWildfireMetadataRepo } from './pg-wildfire-metadata-repo';

describe('PgWildfireMetadataRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let wildfireMetadataRepo: PgWildfireMetadataRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';
  const testCauseId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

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
    wildfireMetadataRepo = new PgWildfireMetadataRepo(db);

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

    // Get or create cause of fire
    let causeOfFire = await db
      .selectFrom('core.cause_of_fire')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('id', '=', testCauseId)
      .executeTakeFirst();

    if (!causeOfFire) {
      causeOfFire = await db
        .insertInto('core.cause_of_fire')
        .values({
          id: testCauseId,
          tenantId: testTenantId,
          value: 'Lightning',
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

  describe('getByIncidentId', () => {
    it('should return wildfire metadata for an incident', async () => {
      const metadataId = new UUID().attributes.value;
      const expectedContainmentDate = new Date('2024-12-31');

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: testCauseId,
          acresBurned: 5000,
          fuelType: 'Mixed',
          containmentPercentage: 75.5,
          expectedFullContainmentDate: expectedContainmentDate,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const metadata = await wildfireMetadataRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(metadata).not.toBeNull();
      expect(metadata?.tenantId.attributes.value).toBe(testTenantId);
      expect(metadata?.incidentId.attributes.value).toBe(testIncidentId);
      expect(metadata?.cause?.attributes.value).toBe(testCauseId);
      expect(metadata?.acresBurned).toBe(5000);
      expect(metadata?.fuelType).toBe('Mixed');
      expect(metadata?.containmentPercentage).toBe(75.5);
      expect(metadata?.expectedFullContainmentDate).toEqual(expectedContainmentDate);
    });

    it('should return wildfire metadata with null optional fields', async () => {
      const metadataId = new UUID().attributes.value;

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: null,
          acresBurned: null,
          fuelType: null,
          containmentPercentage: 0,
          expectedFullContainmentDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const metadata = await wildfireMetadataRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(metadata).not.toBeNull();
      expect(metadata?.cause).toBeNull();
      expect(metadata?.acresBurned).toBeNull();
      expect(metadata?.fuelType).toBeNull();
      expect(metadata?.containmentPercentage).toBe(0);
      expect(metadata?.expectedFullContainmentDate).toBeNull();
    });

    it('should return null when no metadata exists', async () => {
      const metadata = await wildfireMetadataRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(metadata).toBeNull();
    });

    it('should not return soft-deleted metadata', async () => {
      const metadataId = new UUID().attributes.value;

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: testCauseId,
          acresBurned: 1000,
          fuelType: 'Grass',
          containmentPercentage: 50,
          expectedFullContainmentDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          deletedAt: new Date(),
        })
        .execute();

      const metadata = await wildfireMetadataRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(metadata).toBeNull();
    });

    it('should handle 100% containment', async () => {
      const metadataId = new UUID().attributes.value;

      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: testCauseId,
          acresBurned: 2500,
          fuelType: 'Timber',
          containmentPercentage: 100,
          expectedFullContainmentDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const metadata = await wildfireMetadataRepo.getByIncidentId(
        new UUID(testIncidentId),
        new UUID(testTenantId),
      );

      expect(metadata?.containmentPercentage).toBe(100);
    });
  });
});
