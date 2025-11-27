import {
  IntegrationProfile,
  IntegrationProfileType,
  DataSourceType,
  ScheduleType,
  TargetEntityType,
  type DatabaseConfig,
  type WebServiceConfig,
  type ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type { FieldMappingsConfig } from '@domain/schemas/field-mapping.schemas';
import { Transformation } from '@domain/schemas/field-mapping.schemas';
import type { ETLDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgIntegrationProfileRepository } from './integration-profile.repo.pg';
import * as crypto from 'crypto';

describe('PgIntegrationProfileRepository', () => {
  let db: Kysely<ETLDatabase>;
  let repository: PgIntegrationProfileRepository;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let encryptionKey: string;

  const systemUserId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d480');

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    // Generate a 32-byte encryption key for testing
    encryptionKey = crypto.randomBytes(32).toString('hex');
  }, 60000);

  afterAll(async () => {
    await pgContainer?.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<ETLDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repository = new PgIntegrationProfileRepository(db, encryptionKey);
  });

  function createBasicProfile(overrides?: Partial<IntegrationProfile['attributes']>): IntegrationProfile {
    return IntegrationProfile.create(
      {
        tenantId: testTenantId,
        type: IntegrationProfileType.CloudPull,
        isActive: false,
        shouldBatchEntities: false,
        targetEntityType: TargetEntityType.Incident,
        ...overrides,
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
        isDeleted: false,
      },
    );
  }

  describe('save - create new profile', () => {
    it('should create a basic integration profile', async () => {
      const profile = createBasicProfile({
        profileName: 'Test Profile',
      });

      const saved = await repository.save(profile);

      expect(saved.id.attributes.value).toBe(profile.id.attributes.value);
      expect(saved.attributes.tenantId.attributes.value).toBe(testTenantId.attributes.value);
      expect(saved.attributes.profileName).toBe('Test Profile');
      expect(saved.attributes.type).toBe(IntegrationProfileType.CloudPull);
      expect(saved.attributes.isActive).toBe(false);
    });

    it('should create profile with database configuration', async () => {
      const dbConfig: DatabaseConfig = {
        dbType: 'postgresql',
        host: 'localhost',
        port: 5432,
        database: 'test_db',
        username: 'test_user',
        password: 'test_password',
        query: 'SELECT * FROM incidents',
      };

      const profile = createBasicProfile({
        profileName: 'Database Integration',
        dataSourceType: DataSourceType.Database,
        dbConfig,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.dataSourceType).toBe(DataSourceType.Database);
      expect(saved.attributes.dbConfig).toEqual(dbConfig);
      expect(saved.attributes.dbConfig?.password).toBe('test_password'); // Decrypted
    });

    it('should create profile with web service configuration', async () => {
      const webServiceConfig: WebServiceConfig = {
        endpointUrl: 'https://api.example.com/data',
        serviceType: 'rest',
        authMethod: 'apiKey',
        credentials: {
          apiKey: 'secret-key-123',
          apiKeyHeader: 'X-API-Key',
        },
        timeout: 30000,
      };

      const profile = createBasicProfile({
        profileName: 'Web Service Integration',
        dataSourceType: DataSourceType.WebService,
        webServiceConfig,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.dataSourceType).toBe(DataSourceType.WebService);
      expect(saved.attributes.webServiceConfig).toEqual(webServiceConfig);
      expect(saved.attributes.webServiceConfig?.credentials?.apiKey).toBe('secret-key-123'); // Decrypted
    });

    it('should create profile with schedule configuration', async () => {
      const scheduleConfig: ScheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      const profile = createBasicProfile({
        profileName: 'Scheduled Integration',
        scheduleType: ScheduleType.Interval,
        scheduleConfig,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.scheduleType).toBe(ScheduleType.Interval);
      expect(saved.attributes.scheduleConfig).toEqual(scheduleConfig);
    });

    it('should create profile with simple field mappings', async () => {
      const fieldMappings: FieldMappingsConfig = [
        {
          sourcePath: 'incident.name',
          destinationPath: 'title',
        },
        {
          sourcePath: 'incident.description',
          destinationPath: 'description',
        },
      ];

      const profile = createBasicProfile({
        profileName: 'Profile with Mappings',
        fieldMappings,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.fieldMappings).toEqual(fieldMappings);
      expect(saved.attributes.fieldMappings).toHaveLength(2);
    });

    it('should create profile with field mappings and transformations', async () => {
      const fieldMappings: FieldMappingsConfig = [
        {
          sourcePath: 'incident.created_date',
          destinationPath: 'createdAt',
          transformations: [
            {
              transformation: Transformation.ToDate,
              order: 0,
              args: {
                inputFormat: 'YYYY-MM-DD',
                timezone: 'UTC',
              },
            },
          ],
        },
        {
          sourcePath: 'incident.title',
          destinationPath: 'name',
          transformations: [
            {
              transformation: Transformation.Trim,
              order: 0,
              args: {},
            },
            {
              transformation: Transformation.CaseTransform,
              order: 1,
              args: {
                case: 'title',
              },
            },
          ],
        },
      ];

      const profile = createBasicProfile({
        profileName: 'Profile with Transformations',
        fieldMappings,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.fieldMappings).toEqual(fieldMappings);
      expect(saved.attributes.fieldMappings?.[0].transformations).toHaveLength(1);
      expect(saved.attributes.fieldMappings?.[1].transformations).toHaveLength(2);
    });

    it('should create profile with complex transformations', async () => {
      const fieldMappings: FieldMappingsConfig = [
        {
          sourcePath: 'address',
          destinationPath: 'location.address',
          transformations: [
            {
              transformation: Transformation.Concatenate,
              order: 0,
              args: {
                fields: ['street', 'city', 'state', 'zip'],
                separator: ', ',
              },
            },
          ],
        },
        {
          sourcePath: 'coordinates',
          destinationPath: 'location.coordinates',
          transformations: [
            {
              transformation: Transformation.GeocodeAddress,
              order: 0,
              args: {
                provider: 'google',
                addressFields: ['address.street', 'address.city'],
              },
            },
          ],
        },
        {
          sourcePath: 'priority',
          destinationPath: 'priorityLevel',
          transformations: [
            {
              transformation: Transformation.Replace,
              order: 0,
              args: {
                pattern: 'high',
                replacement: '1',
                isRegex: false,
                global: true,
              },
            },
            {
              transformation: Transformation.ToInteger,
              order: 1,
              args: {
                radix: 10,
                fallback: 5,
              },
            },
          ],
        },
      ];

      const profile = createBasicProfile({
        profileName: 'Complex Transformations',
        fieldMappings,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.fieldMappings).toEqual(fieldMappings);
      expect(saved.attributes.fieldMappings?.[2].transformations?.[0].args).toHaveProperty('pattern');
      expect(saved.attributes.fieldMappings?.[2].transformations?.[1].transformation).toBe(Transformation.ToInteger);
    });

    it('should create profile with all transformation types', async () => {
      const fieldMappings: FieldMappingsConfig = [
        {
          sourcePath: 'field1',
          destinationPath: 'output1',
          transformations: [
            { transformation: Transformation.Trim, order: 0, args: {} },
            { transformation: Transformation.Split, order: 1, args: { delimiter: ',' } },
            { transformation: Transformation.Substring, order: 2, args: { start: 0, length: 10 } },
            { transformation: Transformation.DefaultValue, order: 3, args: { value: 'N/A' } },
            { transformation: Transformation.Coalesce, order: 4, args: { fields: ['field1', 'field2'] } },
          ],
        },
      ];

      const profile = createBasicProfile({
        profileName: 'All Transformations',
        fieldMappings,
      });

      const saved = await repository.save(profile);

      expect(saved.attributes.fieldMappings?.[0].transformations).toHaveLength(5);
    });
  });

  describe('save - update existing profile', () => {
    it('should update profile field mappings', async () => {
      const profile = createBasicProfile({
        profileName: 'Initial Profile',
        fieldMappings: [
          {
            sourcePath: 'old.path',
            destinationPath: 'old.destination',
          },
        ],
      });

      const saved = await repository.save(profile);

      const newMappings: FieldMappingsConfig = [
        {
          sourcePath: 'new.path',
          destinationPath: 'new.destination',
          transformations: [
            {
              transformation: Transformation.Trim,
              order: 0,
              args: {},
            },
          ],
        },
      ];

      saved.updateFieldMappings(newMappings, systemUserId);
      const updated = await repository.save(saved);

      expect(updated.attributes.fieldMappings).toEqual(newMappings);
      expect(updated.attributes.fieldMappings?.[0].sourcePath).toBe('new.path');
    });

    it('should preserve encryption on update', async () => {
      const dbConfig: DatabaseConfig = {
        dbType: 'postgresql',
        host: 'localhost',
        port: 5432,
        database: 'test_db',
        username: 'test_user',
        password: 'original_password',
        query: 'SELECT * FROM data',
      };

      const profile = createBasicProfile({
        profileName: 'Encrypted Profile',
        dataSourceType: DataSourceType.Database,
        dbConfig,
      });

      const saved = await repository.save(profile);

      saved.activate(systemUserId);
      const updated = await repository.save(saved);

      expect(updated.attributes.isActive).toBe(true);
      expect(updated.attributes.dbConfig?.password).toBe('original_password'); // Still decrypted correctly
    });

    it('should not allow updating to different tenant', async () => {
      const profile = createBasicProfile();
      const saved = await repository.save(profile);

      // Manually change tenant ID (simulating malicious attempt)
      const differentTenantId = new UUID();
      (saved.attributes as { tenantId: UUID }).tenantId = differentTenantId;

      await expect(repository.save(saved)).rejects.toThrow('Tenant mismatch');
    });
  });

  describe('findById', () => {
    it('should find profile by ID', async () => {
      const profile = createBasicProfile({
        profileName: 'Findable Profile',
      });

      await repository.save(profile);
      const found = await repository.findById(profile.id, testTenantId);

      expect(found).not.toBeNull();
      expect(found?.id.attributes.value).toBe(profile.id.attributes.value);
      expect(found?.attributes.profileName).toBe('Findable Profile');
    });

    it('should return null for non-existent profile', async () => {
      const found = await repository.findById(new UUID(), testTenantId);
      expect(found).toBeNull();
    });

    it('should not find deleted profile', async () => {
      const profile = createBasicProfile();
      const saved = await repository.save(profile);

      await repository.delete(saved.id, testTenantId, systemUserId);

      const found = await repository.findById(saved.id, testTenantId);
      expect(found).toBeNull();
    });

    it('should find profile with field mappings', async () => {
      const fieldMappings: FieldMappingsConfig = [
        {
          sourcePath: 'test.source',
          destinationPath: 'test.dest',
          transformations: [
            {
              transformation: Transformation.Trim,
              order: 0,
              args: {},
            },
          ],
        },
      ];

      const profile = createBasicProfile({
        profileName: 'Profile with Mappings',
        fieldMappings,
      });

      await repository.save(profile);
      const found = await repository.findById(profile.id, testTenantId);

      expect(found?.attributes.fieldMappings).toEqual(fieldMappings);
    });
  });

  describe('findMany', () => {
    it('should find all profiles for tenant', async () => {
      await repository.save(createBasicProfile({ profileName: 'Profile 1' }));
      await repository.save(createBasicProfile({ profileName: 'Profile 2' }));

      const result = await repository.findMany({
        tenantId: testTenantId,
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should filter by isActive', async () => {
      const activeProfile = createBasicProfile({ profileName: 'Active', isActive: true });
      const inactiveProfile = createBasicProfile({ profileName: 'Inactive', isActive: false });

      await repository.save(activeProfile);
      await repository.save(inactiveProfile);

      const result = await repository.findMany({
        tenantId: testTenantId,
        isActive: true,
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(1);
      expect(result.data[0].attributes.profileName).toBe('Active');
    });

    it('should paginate results', async () => {
      for (let i = 0; i < 5; i++) {
        await repository.save(createBasicProfile({ profileName: `Profile ${i}` }));
      }

      const page1 = await repository.findMany({
        tenantId: testTenantId,
        page: 1,
        limit: 2,
      });

      expect(page1.data).toHaveLength(2);
      expect(page1.total).toBe(5);
      expect(page1.page).toBe(1);

      const page2 = await repository.findMany({
        tenantId: testTenantId,
        page: 2,
        limit: 2,
      });

      expect(page2.data).toHaveLength(2);
      expect(page2.page).toBe(2);
    });
  });

  describe('delete', () => {
    it('should soft delete profile', async () => {
      const profile = createBasicProfile({ profileName: 'To Delete' });
      const saved = await repository.save(profile);

      await repository.delete(saved.id, testTenantId, systemUserId);

      const found = await repository.findById(saved.id, testTenantId);
      expect(found).toBeNull();
    });

    it('should not delete profile from different tenant', async () => {
      const profile = createBasicProfile({ profileName: 'Protected Profile' });
      const saved = await repository.save(profile);

      const differentTenantId = new UUID();
      await repository.delete(saved.id, differentTenantId, systemUserId);

      // Profile should still exist for original tenant
      const found = await repository.findById(saved.id, testTenantId);
      expect(found).not.toBeNull();
    });
  });

  describe('field mapping validation through save/load', () => {
    it('should validate and preserve complex nested transformations', async () => {
      const complexMappings: FieldMappingsConfig = [
        {
          sourcePath: 'incident.datetime',
          destinationPath: 'occurredAt',
          transformations: [
            {
              transformation: Transformation.ToDate,
              order: 0,
              args: {
                inputFormat: 'MM/DD/YYYY HH:mm:ss',
                timezone: 'America/Los_Angeles',
              },
            },
            {
              transformation: Transformation.TimezoneConvert,
              order: 1,
              args: {
                fromTimezone: 'America/Los_Angeles',
                toTimezone: 'UTC',
              },
            },
            {
              transformation: Transformation.DateFormat,
              order: 2,
              args: {
                format: 'ISO8601',
                timezone: 'UTC',
              },
            },
          ],
        },
      ];

      const profile = createBasicProfile({
        profileName: 'Complex DateTime Profile',
        fieldMappings: complexMappings,
      });

      const saved = await repository.save(profile);
      const retrieved = await repository.findById(saved.id, testTenantId);

      expect(retrieved?.attributes.fieldMappings).toEqual(complexMappings);
      expect(retrieved?.attributes.fieldMappings?.[0].transformations).toHaveLength(3);
      expect(retrieved?.attributes.fieldMappings?.[0].transformations?.[1].args).toHaveProperty('fromTimezone');
    });

    it('should handle empty transformations array', async () => {
      const mappings: FieldMappingsConfig = [
        {
          sourcePath: 'simple.field',
          destinationPath: 'simple.output',
          transformations: [],
        },
      ];

      const profile = createBasicProfile({
        fieldMappings: mappings,
      });

      const saved = await repository.save(profile);
      const retrieved = await repository.findById(saved.id, testTenantId);

      expect(retrieved?.attributes.fieldMappings?.[0].transformations).toEqual([]);
    });

    it('should handle mappings without transformations', async () => {
      const mappings: FieldMappingsConfig = [
        {
          sourcePath: 'direct.field',
          destinationPath: 'direct.output',
        },
      ];

      const profile = createBasicProfile({
        fieldMappings: mappings,
      });

      const saved = await repository.save(profile);
      const retrieved = await repository.findById(saved.id, testTenantId);

      expect(retrieved?.attributes.fieldMappings?.[0].transformations).toBeUndefined();
    });
  });
});
