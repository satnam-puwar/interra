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
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';
  const testIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';
  const testCauseId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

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
    wildfireMetadataRepo = new PgWildfireMetadataRepo(db);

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

    // Get or create cause of fire
    let causeOfFire = await db
      .selectFrom('core.cause_of_fire')
      .select('id')
      .where('tenantId', '=', testTenantId)
      .where('id', '=', testCauseId)
      .executeTakeFirst();

    causeOfFire ??= await db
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

  describe('save', () => {
    it('should insert new wildfire metadata with all fields', async () => {
      const metadataId = new UUID();
      const expectedContainmentDate = new Date('2024-12-31');
      const controlDate = new Date('2024-12-25');

      const metadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          cause: new UUID(testCauseId),
          acresBurned: 5000,
          fuelType: 'Mixed',
          containmentPercentage: 75.5,
          expectedFullContainmentDate: expectedContainmentDate,
          controlDate,
        },
        {
          id: metadataId,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(metadata);

      expect(savedMetadata.id.attributes.value).toBe(metadataId.attributes.value);
      expect(savedMetadata.cause?.attributes.value).toBe(testCauseId);
      expect(savedMetadata.acresBurned).toBe(5000);
      expect(savedMetadata.fuelType).toBe('Mixed');
      expect(savedMetadata.containmentPercentage).toBe(75.5);
      expect(savedMetadata.expectedFullContainmentDate).toEqual(expectedContainmentDate);
      expect(savedMetadata.controlDate).toEqual(controlDate);

      // Verify in database
      const dbMetadata = await db
        .selectFrom('core.incident_metadata_wildfire')
        .where('id', '=', metadataId.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbMetadata).not.toBeNull();
      expect(dbMetadata?.acresBurned).toBe(5000);
      expect(dbMetadata?.fuelType).toBe('Mixed');
      expect(dbMetadata?.controlDate).toEqual(controlDate);
    });

    it('should insert wildfire metadata with only required fields', async () => {
      const metadataId = new UUID();

      const metadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          containmentPercentage: 0,
        },
        {
          id: metadataId,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(metadata);

      expect(savedMetadata.id.attributes.value).toBe(metadataId.attributes.value);
      expect(savedMetadata.cause).toBeUndefined();
      expect(savedMetadata.acresBurned).toBeUndefined();
      expect(savedMetadata.fuelType).toBeUndefined();
      expect(savedMetadata.containmentPercentage).toBe(0);
      expect(savedMetadata.expectedFullContainmentDate).toBeUndefined();
      expect(savedMetadata.controlDate).toBeUndefined();
    });

    it('should update existing wildfire metadata (upsert on conflict)', async () => {
      const metadataId = new UUID();

      // Insert initial metadata
      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: null,
          acresBurned: 1000,
          fuelType: 'Grass',
          containmentPercentage: 25,
          expectedFullContainmentDate: null,
          controlDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Update via save (upsert)
      const controlDate = new Date('2025-01-10');
      const updateMetadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          cause: new UUID(testCauseId),
          acresBurned: 5000,
          fuelType: 'Timber',
          containmentPercentage: 75,
          expectedFullContainmentDate: new Date('2025-01-15'),
          controlDate,
        },
        {
          id: metadataId,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(updateMetadata);

      expect(savedMetadata.id.attributes.value).toBe(metadataId.attributes.value);
      expect(savedMetadata.cause?.attributes.value).toBe(testCauseId);
      expect(savedMetadata.acresBurned).toBe(5000);
      expect(savedMetadata.fuelType).toBe('Timber');
      expect(savedMetadata.containmentPercentage).toBe(75);
      expect(savedMetadata.controlDate).toEqual(controlDate);

      // Verify in database
      const dbMetadata = await db
        .selectFrom('core.incident_metadata_wildfire')
        .where('id', '=', metadataId.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbMetadata?.acresBurned).toBe(5000);
      expect(dbMetadata?.fuelType).toBe('Timber');
      expect(Number(dbMetadata?.containmentPercentage)).toBe(75);
      expect(dbMetadata?.controlDate).toEqual(controlDate);
    });

    it('should update updatedAt timestamp on conflict', async () => {
      const metadataId = new UUID();

      // Insert initial metadata
      const initialInsert = await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: null,
          acresBurned: 1000,
          fuelType: 'Grass',
          containmentPercentage: 25,
          expectedFullContainmentDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .returningAll()
        .executeTakeFirst();

      const originalUpdatedAt = initialInsert?.updatedAt;

      // Wait to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      // Update via save
      const updateMetadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          acresBurned: 2000,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(updateMetadata);

      expect(savedMetadata.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt!.getTime());
    });

    it('should handle updating from 0 to 100% containment', async () => {
      const metadataId = new UUID();

      // Insert with 0% containment
      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: null,
          acresBurned: 5000,
          fuelType: 'Mixed',
          containmentPercentage: 0,
          expectedFullContainmentDate: null,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Update to 100% containment
      const updateMetadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          acresBurned: 5000,
          fuelType: 'Mixed',
          containmentPercentage: 100,
        },
        {
          id: metadataId,
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(updateMetadata);

      expect(savedMetadata.containmentPercentage).toBe(100);
    });

    it('should update updatedBy field on upsert', async () => {
      const metadataId = new UUID();
      const user1 = new UUID(systemUserId);
      const user2 = new UUID();

      // Insert with user1
      await db
        .insertInto('core.incident_metadata_wildfire')
        .values({
          id: metadataId.attributes.value,
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: null,
          acresBurned: 1000,
          fuelType: 'Grass',
          containmentPercentage: 25,
          expectedFullContainmentDate: null,
          createdBy: user1.attributes.value,
          updatedBy: user1.attributes.value,
        })
        .execute();

      // Update with user2
      const updateMetadata = new (await import('@domain/entities')).WildfireMetadata(
        {
          tenantId: new UUID(testTenantId),
          incidentId: new UUID(testIncidentId),
          acresBurned: 2000,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdBy: user1,
          updatedBy: user2,
        },
      );

      const savedMetadata = await wildfireMetadataRepo.save(updateMetadata);

      expect(savedMetadata.updatedBy.attributes.value).toBe(user2.attributes.value);
      expect(savedMetadata.createdBy.attributes.value).toBe(user1.attributes.value);
    });

    it('should handle different fuel types', async () => {
      const testFuelTypes = ['Grass', 'Timber', 'Brush', 'Mixed'];

      for (const fuelType of testFuelTypes) {
        const metadataId = new UUID();
        const metadata = new (await import('@domain/entities')).WildfireMetadata(
          {
            tenantId: new UUID(testTenantId),
            incidentId: new UUID(testIncidentId),
            fuelType,
            containmentPercentage: 50,
          },
          {
            id: metadataId,
            createdBy: new UUID(systemUserId),
            updatedBy: new UUID(systemUserId),
          },
        );

        const savedMetadata = await wildfireMetadataRepo.save(metadata);
        expect(savedMetadata.fuelType).toBe(fuelType);
      }
    });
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

      const metadata = await wildfireMetadataRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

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

      const metadata = await wildfireMetadataRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(metadata).not.toBeNull();
      expect(metadata?.cause).toBeUndefined();
      expect(metadata?.acresBurned).toBeUndefined();
      expect(metadata?.fuelType).toBeUndefined();
      expect(metadata?.containmentPercentage).toBe(0);
      expect(metadata?.expectedFullContainmentDate).toBeUndefined();
    });

    it('should return null when no metadata exists', async () => {
      const metadata = await wildfireMetadataRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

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

      const metadata = await wildfireMetadataRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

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

      const metadata = await wildfireMetadataRepo.getByIncidentId(new UUID(testIncidentId), new UUID(testTenantId));

      expect(metadata?.containmentPercentage).toBe(100);
    });
  });
});
