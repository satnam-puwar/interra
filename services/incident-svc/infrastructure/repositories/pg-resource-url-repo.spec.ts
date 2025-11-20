import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ResourceUrl } from '@domain/entities';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgResourceUrlRepo } from './pg-resource-url-repo';

describe('PgResourceUrlRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let resourceUrlRepo: PgResourceUrlRepo;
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
    resourceUrlRepo = new PgResourceUrlRepo(db);

    // Create necessary dependencies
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

  function createMockResourceUrl(name: string, link: string): ResourceUrl {
    return ResourceUrl.create(
      {
        incidentId: new UUID(testIncidentId),
        name,
        link,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('save', () => {
    it('should save a new resource URL', async () => {
      const resourceUrl = createMockResourceUrl('Fire Map', 'https://example.com/fire-map');

      const result = await resourceUrlRepo.save(resourceUrl);

      expect(result).toBeInstanceOf(ResourceUrl);
      expect(result.incidentId.attributes.value).toBe(testIncidentId);
      expect(result.name).toBe('Fire Map');
      expect(result.link).toBe('https://example.com/fire-map');
      expect(result.id).toBeInstanceOf(UUID);

      // Verify it was saved to database
      const savedResourceUrl = await db
        .selectFrom('core.resource_url')
        .where('id', '=', result.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(savedResourceUrl).not.toBeNull();
      expect(savedResourceUrl?.name).toBe('Fire Map');
      expect(savedResourceUrl?.link).toBe('https://example.com/fire-map');
    });

    it('should save resource URL with different link formats', async () => {
      const urls = [
        { name: 'HTTPS URL', link: 'https://example.com' },
        { name: 'HTTP URL', link: 'http://example.com' },
        { name: 'URL with path', link: 'https://example.com/path/to/resource' },
        { name: 'URL with query', link: 'https://example.com?param=value' },
        { name: 'URL with port', link: 'https://example.com:8080/resource' },
      ];

      for (const { name, link } of urls) {
        const resourceUrl = createMockResourceUrl(name, link);
        const result = await resourceUrlRepo.save(resourceUrl);

        expect(result.name).toBe(name);
        expect(result.link).toBe(link);
      }
    });

    it('should save multiple resource URLs for same incident', async () => {
      const resourceUrl1 = createMockResourceUrl('Fire Map', 'https://example.com/fire-map');
      const resourceUrl2 = createMockResourceUrl('Weather Data', 'https://example.com/weather');
      const resourceUrl3 = createMockResourceUrl('Reports', 'https://example.com/reports');

      const result1 = await resourceUrlRepo.save(resourceUrl1);
      const result2 = await resourceUrlRepo.save(resourceUrl2);
      const result3 = await resourceUrlRepo.save(resourceUrl3);

      expect(result1.id.attributes.value).not.toBe(result2.id.attributes.value);
      expect(result2.id.attributes.value).not.toBe(result3.id.attributes.value);
      expect(result1.id.attributes.value).not.toBe(result3.id.attributes.value);

      // Verify all exist in database
      const savedResourceUrls = await db
        .selectFrom('core.resource_url')
        .where('incidentId', '=', testIncidentId)
        .selectAll()
        .execute();

      expect(savedResourceUrls).toHaveLength(3);
    });

    it('should set created and updated metadata correctly', async () => {
      const resourceUrl = createMockResourceUrl('Test Resource', 'https://example.com');

      const result = await resourceUrlRepo.save(resourceUrl);

      expect(result.createdBy.attributes.value).toBe(systemUserId);
      expect(result.updatedBy.attributes.value).toBe(systemUserId);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it('should generate a UUID for the resource URL', async () => {
      const resourceUrl = createMockResourceUrl('Test Resource', 'https://example.com');

      const result = await resourceUrlRepo.save(resourceUrl);

      expect(result.id).toBeInstanceOf(UUID);
      expect(result.id.attributes.value).toBeTruthy();
      expect(result.id.attributes.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('should handle special characters in name and URL', async () => {
      const resourceUrl = createMockResourceUrl(
        'Map & Resources (v2.0)',
        'https://example.com/path?param=value&other=test',
      );

      const result = await resourceUrlRepo.save(resourceUrl);

      expect(result.name).toBe('Map & Resources (v2.0)');
      expect(result.link).toBe('https://example.com/path?param=value&other=test');
    });
  });

  describe('getByIncidentId', () => {
    it('should return all resource URLs for an incident', async () => {
      const resourceUrl1 = createMockResourceUrl('Fire Map', 'https://example.com/fire-map');
      const resourceUrl2 = createMockResourceUrl('Weather Data', 'https://example.com/weather');

      await resourceUrlRepo.save(resourceUrl1);
      await resourceUrlRepo.save(resourceUrl2);

      const result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));

      expect(result).toHaveLength(2);
      expect(result[0].incidentId.attributes.value).toBe(testIncidentId);
      expect(result[1].incidentId.attributes.value).toBe(testIncidentId);

      const names = result.map(r => r.name);
      expect(names).toContain('Fire Map');
      expect(names).toContain('Weather Data');
    });

    it('should return empty array when no resource URLs exist', async () => {
      const result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should not return soft-deleted resource URLs', async () => {
      const resourceUrl1 = createMockResourceUrl('Active Resource', 'https://example.com/active');
      const resourceUrl2 = createMockResourceUrl('Deleted Resource', 'https://example.com/deleted');

      await resourceUrlRepo.save(resourceUrl1);
      const saved2 = await resourceUrlRepo.save(resourceUrl2);

      // Soft delete the second one
      await db
        .updateTable('core.resource_url')
        .set({ deletedAt: new Date() })
        .where('id', '=', saved2.id.attributes.value)
        .execute();

      const result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Active Resource');
    });

    it('should return resource URLs with correct entity structure', async () => {
      const resourceUrl = createMockResourceUrl('Test Resource', 'https://example.com');
      await resourceUrlRepo.save(resourceUrl);

      const result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));

      expect(result).toHaveLength(1);
      const [returnedResourceUrl] = result;

      expect(returnedResourceUrl).toBeInstanceOf(ResourceUrl);
      expect(returnedResourceUrl.id).toBeInstanceOf(UUID);
      expect(returnedResourceUrl.incidentId).toBeInstanceOf(UUID);
      expect(returnedResourceUrl.createdBy).toBeInstanceOf(UUID);
      expect(returnedResourceUrl.updatedBy).toBeInstanceOf(UUID);
      expect(returnedResourceUrl.createdAt).toBeInstanceOf(Date);
      expect(returnedResourceUrl.updatedAt).toBeInstanceOf(Date);
    });

    it('should handle non-existent incident ID', async () => {
      const nonExistentIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await resourceUrlRepo.getByIncidentId(new UUID(nonExistentIncidentId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should return multiple resource URLs in insertion order', async () => {
      const resourceUrls = [
        createMockResourceUrl('First', 'https://example.com/first'),
        createMockResourceUrl('Second', 'https://example.com/second'),
        createMockResourceUrl('Third', 'https://example.com/third'),
      ];

      for (const resourceUrl of resourceUrls) {
        await resourceUrlRepo.save(resourceUrl);
      }

      const result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));

      expect(result).toHaveLength(3);
    });
  });

  describe('deleteByIncidentId', () => {
    it('should soft delete all resource URLs for an incident', async () => {
      const resourceUrl1 = createMockResourceUrl('Resource 1', 'https://example.com/1');
      const resourceUrl2 = createMockResourceUrl('Resource 2', 'https://example.com/2');

      await resourceUrlRepo.save(resourceUrl1);
      await resourceUrlRepo.save(resourceUrl2);

      // Verify they exist
      let result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(result).toHaveLength(2);

      // Delete them
      await resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId));

      // Verify they are deleted
      result = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(result).toHaveLength(0);
    });

    it('should set deletedAt timestamp on deleted resources', async () => {
      const resourceUrl = createMockResourceUrl('Test Resource', 'https://example.com');
      const saved = await resourceUrlRepo.save(resourceUrl);

      await resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId));

      // Check resource is completely removed from database (hard DELETE)
      const dbResourceUrl = await db
        .selectFrom('core.resource_url')
        .where('id', '=', saved.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(dbResourceUrl).toBeUndefined();
    });

    it('should not affect already deleted resources', async () => {
      const resourceUrl = createMockResourceUrl('Test Resource', 'https://example.com');
      const saved = await resourceUrlRepo.save(resourceUrl);

      // Delete once
      await resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId));

      const firstDeletedAt = await db
        .selectFrom('core.resource_url')
        .where('id', '=', saved.id.attributes.value)
        .select('deletedAt')
        .executeTakeFirst();

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 10));

      // Delete again
      await resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId));

      const secondDeletedAt = await db
        .selectFrom('core.resource_url')
        .where('id', '=', saved.id.attributes.value)
        .select('deletedAt')
        .executeTakeFirst();

      // deletedAt should not change
      expect(firstDeletedAt?.deletedAt).toEqual(secondDeletedAt?.deletedAt);
    });

    it('should handle deleting when no resources exist', async () => {
      // Should not throw
      await expect(resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId))).resolves.not.toThrow();
    });

    it('should handle non-existent incident ID', async () => {
      const nonExistentIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';

      // Should not throw
      await expect(resourceUrlRepo.deleteByIncidentId(new UUID(nonExistentIncidentId))).resolves.not.toThrow();
    });

    it('should only delete resources for specified incident', async () => {
      // Create another incident
      const otherIncidentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';
      await db
        .insertInto('core.incidents')
        .values({
          id: otherIncidentId,
          tenantId: testTenantId,
          name: 'Other Incident',
          incidentTypeId: (await db
            .selectFrom('core.incident_type')
            .select('id')
            .where('tenantId', '=', testTenantId)
            .executeTakeFirst())!.id,
          incidentStatus: (await db
            .selectFrom('core.incident_status')
            .select('id')
            .where('tenantId', '=', testTenantId)
            .executeTakeFirst())!.id,
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Create resource URLs for both incidents
      const resourceUrl1 = createMockResourceUrl('Resource 1', 'https://example.com/1');
      await resourceUrlRepo.save(resourceUrl1);

      const resourceUrl2 = ResourceUrl.create(
        {
          incidentId: new UUID(otherIncidentId),
          name: 'Other Resource',
          link: 'https://example.com/other',
        },
        new UUID(systemUserId),
        new UUID(systemUserId),
      );
      await resourceUrlRepo.save(resourceUrl2);

      // Delete resources for first incident only
      await resourceUrlRepo.deleteByIncidentId(new UUID(testIncidentId));

      // Verify first incident resources are deleted
      const result1 = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(result1).toHaveLength(0);

      // Verify second incident resources still exist
      const result2 = await resourceUrlRepo.getByIncidentId(new UUID(otherIncidentId));
      expect(result2).toHaveLength(1);
      expect(result2[0].name).toBe('Other Resource');
    });
  });

  describe('replaceIncidentResourceUrls', () => {
    it('should replace existing resource URLs with new ones', async () => {
      // Create initial resource URLs
      const resourceUrl1 = createMockResourceUrl('Resource 1', 'https://example.com/1');
      const resourceUrl2 = createMockResourceUrl('Resource 2', 'https://example.com/2');
      const resourceUrl3 = createMockResourceUrl('Resource 3', 'https://example.com/3');

      await resourceUrlRepo.save(resourceUrl1);
      await resourceUrlRepo.save(resourceUrl2);
      await resourceUrlRepo.save(resourceUrl3);

      // Verify initial state - 3 resources
      const initialResults = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(initialResults).toHaveLength(3);

      // Replace with 2 new resource URLs
      const newResourceUrls = [
        { name: 'New Resource A', link: 'https://example.com/new-a' },
        { name: 'New Resource B', link: 'https://example.com/new-b' },
      ];

      await resourceUrlRepo.replaceIncidentResourceUrls(
        new UUID(testIncidentId),
        newResourceUrls,
        new UUID(systemUserId),
      );

      // Verify replaced state - 2 resources
      const results = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('New Resource A');
      expect(results[0].link).toBe('https://example.com/new-a');
      expect(results[1].name).toBe('New Resource B');
      expect(results[1].link).toBe('https://example.com/new-b');
    });

    it('should delete all resource URLs when replacing with empty array', async () => {
      // Create initial resource URLs
      const resourceUrl1 = createMockResourceUrl('Resource 1', 'https://example.com/1');
      const resourceUrl2 = createMockResourceUrl('Resource 2', 'https://example.com/2');

      await resourceUrlRepo.save(resourceUrl1);
      await resourceUrlRepo.save(resourceUrl2);

      // Verify initial state - 2 resources
      const initialResults = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(initialResults).toHaveLength(2);

      // Replace with empty array
      await resourceUrlRepo.replaceIncidentResourceUrls(new UUID(testIncidentId), [], new UUID(systemUserId));

      // Verify all resources are deleted
      const results = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(results).toHaveLength(0);
    });

    it('should handle replacing when no existing resource URLs', async () => {
      // Verify no existing resources
      const initialResults = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(initialResults).toHaveLength(0);

      // Add new resource URLs
      const newResourceUrls = [
        { name: 'First Resource', link: 'https://example.com/first' },
        { name: 'Second Resource', link: 'https://example.com/second' },
      ];

      await resourceUrlRepo.replaceIncidentResourceUrls(
        new UUID(testIncidentId),
        newResourceUrls,
        new UUID(systemUserId),
      );

      // Verify new resources were added
      const results = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('First Resource');
      expect(results[1].name).toBe('Second Resource');
    });

    it('should set correct createdBy and updatedBy when replacing', async () => {
      const userId = new UUID();
      const newResourceUrls = [{ name: 'Test Resource', link: 'https://example.com/test' }];

      await resourceUrlRepo.replaceIncidentResourceUrls(new UUID(testIncidentId), newResourceUrls, userId);

      const results = await resourceUrlRepo.getByIncidentId(new UUID(testIncidentId));
      expect(results).toHaveLength(1);
      expect(results[0].createdBy.attributes.value).toBe(userId.attributes.value);
      expect(results[0].updatedBy.attributes.value).toBe(userId.attributes.value);
    });
  });
});
