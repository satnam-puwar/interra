import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  IntegrationProfile,
  type DatabaseConfig,
  type ScheduleConfig,
  type WebServiceConfig,
} from './integration-profile.entity';

describe('IntegrationProfile Entity', () => {
  const mockUserId = new UUID();
  const mockTenantId = new UUID();

  const mockDatabaseConfig: DatabaseConfig = {
    host: 'localhost',
    port: 5432,
    database: 'test_db',
    username: 'test_user',
    password: 'test_password',
    dbType: 'postgresql',
    query: 'SELECT * FROM incidents',
  };

  const mockScheduleConfig: ScheduleConfig = {
    intervalValue: 5,
    intervalUnit: 'minutes',
  };

  describe('create', () => {
    it('should create a new integration profile with minimal attributes', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      expect(profile).toBeInstanceOf(IntegrationProfile);
      expect(profile.attributes.tenantId).toBe(mockTenantId);
      expect(profile.attributes.type).toBe('cloud_pull');
      expect(profile.attributes.isActive).toBe(false);
      expect(profile.attributes.targetEntityType).toBe('incident');
    });

    it('should create a profile with full cloud pull configuration', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',

          profileName: 'Test Integration',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
          scheduleType: 'interval',
          scheduleConfig: mockScheduleConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      expect(profile.attributes.profileName).toBe('Test Integration');
      expect(profile.attributes.dataSourceType).toBe('database');
      expect(profile.attributes.dataSourceConfig).toEqual(mockDatabaseConfig);
      expect(profile.attributes.scheduleType).toBe('interval');
      expect(profile.attributes.scheduleConfig).toEqual(mockScheduleConfig);
    });
  });

  describe('activate', () => {
    it('should activate an inactive profile', async () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const beforeUpdate = profile.updatedAt;
      // Small delay to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));
      profile.activate(mockUserId);

      expect(profile.attributes.isActive).toBe(true);
      expect(profile.updatedBy).toBe(mockUserId);
      expect(profile.updatedAt.getTime()).toBeGreaterThan(beforeUpdate.getTime());
    });
  });

  describe('deactivate', () => {
    it('should deactivate an active profile', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      profile.deactivate(mockUserId);

      expect(profile.attributes.isActive).toBe(false);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('delete', () => {
    it('should mark profile as deleted and update audit fields', async () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const beforeDelete = profile.updatedAt;
      // Small delay to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      profile.delete(mockUserId);

      expect(profile.isDeleted).toBe(true);
      expect(profile.updatedBy).toBe(mockUserId);
      expect(profile.updatedAt.getTime()).toBeGreaterThan(beforeDelete.getTime());
    });
  });

  describe('setWorkflowId', () => {
    it('should set the workflow ID', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const workflowId = 'workflow-123';
      profile.setWorkflowId(workflowId, mockUserId);

      expect(profile.attributes.workflowId).toBe(workflowId);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('setScheduleId', () => {
    it('should set the schedule ID', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const scheduleId = 'schedule-123';
      profile.setScheduleId(scheduleId, mockUserId);

      expect(profile.attributes.scheduleId).toBe(scheduleId);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('updateSchedule', () => {
    it('should update schedule type and config', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const newScheduleConfig: ScheduleConfig = {
        intervalValue: 10,
        intervalUnit: 'minutes',
      };

      profile.updateSchedule('interval', newScheduleConfig, mockUserId);

      expect(profile.attributes.scheduleType).toBe('interval');
      expect(profile.attributes.scheduleConfig).toEqual(newScheduleConfig);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('updateDataSource', () => {
    it('should update database configuration', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const newDbConfig: DatabaseConfig = {
        ...mockDatabaseConfig,
        query: 'SELECT * FROM updated_incidents',
      };

      profile.updateDataSource({ dataSourceType: 'database', dataSourceConfig: newDbConfig }, mockUserId);

      expect(profile.attributes.dataSourceType).toBe('database');
      expect(profile.attributes.dataSourceConfig).toEqual(newDbConfig);
      expect(profile.updatedBy).toBe(mockUserId);
    });

    it('should replace data source config when updating to a different type', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',

          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const webServiceConfig: WebServiceConfig = {
        endpointUrl: 'https://api.example.com/data',
        serviceType: 'rest',
        authMethod: 'none',
      };

      profile.updateDataSource({ dataSourceType: 'web_service', dataSourceConfig: webServiceConfig }, mockUserId);

      expect(profile.attributes.dataSourceType).toBe('web_service');
      expect(profile.attributes.dataSourceConfig).toEqual(webServiceConfig);
    });
  });

  describe('getWorkflowConfig', () => {
    it('should generate workflow config with all profile details', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',

          profileName: 'Test Profile',
          dataSourceType: 'database',
          dataSourceConfig: mockDatabaseConfig,
          scheduleType: 'interval',
          scheduleConfig: mockScheduleConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      );

      const workflowConfig = profile.getWorkflowConfig();

      expect(workflowConfig.profileId).toBe(profile.id.attributes.value);
      expect(workflowConfig.profileType).toBe('cloud_pull');
      expect(workflowConfig.tenantId).toBe(mockTenantId.attributes.value);
      expect(workflowConfig.targetEntityType).toBe('incident');
      expect(workflowConfig.profileName).toBe('Test Profile');
      expect(workflowConfig.dataSourceType).toBe('database');
      expect(workflowConfig.dataSourceConfig).toEqual(mockDatabaseConfig);
      expect(workflowConfig.scheduleType).toBe('interval');
      expect(workflowConfig.scheduleConfig).toEqual(mockScheduleConfig);
    });
  });

  describe('validation', () => {
    describe('Database configuration', () => {
      it('should accept database config with query', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const dbConfigWithQuery = {
          ...mockDatabaseConfig,
          query: 'SELECT * FROM incidents',
        };

        expect(() => {
          profile.updateDataSource({ dataSourceType: 'database', dataSourceConfig: dbConfigWithQuery }, mockUserId);
        }).not.toThrow();
        expect(profile.attributes.dataSourceConfig).toEqual(dbConfigWithQuery);
      });

      it('should accept database config with storedProcedure', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const dbConfigWithStoredProc = {
          ...mockDatabaseConfig,
          storedProcedure: 'sp_get_incidents',
        };

        expect(() => {
          profile.updateDataSource(
            { dataSourceType: 'database', dataSourceConfig: dbConfigWithStoredProc },
            mockUserId,
          );
        }).not.toThrow();
        expect(profile.attributes.dataSourceConfig).toEqual(dbConfigWithStoredProc);
      });

      it('should reject database config without query or storedProcedure', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const invalidDbConfig = {
          ...mockDatabaseConfig,
          // Omit query and storedProcedure to test validation
        };
        delete (invalidDbConfig as { query?: string }).query;

        expect(() => {
          profile.updateDataSource({ dataSourceType: 'database', dataSourceConfig: invalidDbConfig }, mockUserId);
        }).toThrow(/Invalid Database configuration/);
      });

      it('should reject database config with whitespace-only query', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const dbConfigWithWhitespace = {
          ...mockDatabaseConfig,
          query: '   ', // Whitespace-only is now rejected by NonEmptyString pattern
        };

        // Whitespace-only strings are now rejected by schema pattern validation
        expect(() => {
          profile.updateDataSource(
            { dataSourceType: 'database', dataSourceConfig: dbConfigWithWhitespace },
            mockUserId,
          );
        }).toThrow(/Invalid Database configuration/);
      });

      it('should reject database config with whitespace-only host', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const dbConfigWithWhitespaceHost = {
          ...mockDatabaseConfig,
          host: '   ', // Whitespace-only is now rejected
        };

        expect(() => {
          profile.updateDataSource(
            { dataSourceType: 'database', dataSourceConfig: dbConfigWithWhitespaceHost },
            mockUserId,
          );
        }).toThrow(/Invalid Database configuration/);
      });
    });

    describe('File Location configuration', () => {
      it('should accept file location config with fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const fileLocationConfig = {
          locationType: 's3' as const,
          bucket: 'my-bucket',
          path: '/data',
          fileNamingPattern: '*.csv',
          credentials: {
            accessKeyId: 'test-key',
            secretAccessKey: 'test-secret',
            region: 'us-west-2',
          },
        };

        expect(() => {
          profile.updateDataSource(
            { dataSourceType: 'file_location', dataSourceConfig: fileLocationConfig },
            mockUserId,
          );
        }).not.toThrow();
        expect(profile.attributes.dataSourceConfig).toEqual(fileLocationConfig);
      });

      it('should reject file location config without fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        // Test with fileNamingPattern omitted entirely to verify validation rejects it
        const invalidFileConfig = {
          locationType: 's3' as const,
          bucket: 'my-bucket',
          path: '/data',
          // fileNamingPattern intentionally omitted to test validation
          credentials: {
            accessKeyId: 'test-key',
            secretAccessKey: 'test-secret',
            region: 'us-west-2',
          },
        };

        expect(() => {
          profile.updateDataSource(
            // @ts-expect-error - Testing validation with missing required field
            { dataSourceType: 'file_location', dataSourceConfig: invalidFileConfig },
            mockUserId,
          );
        }).toThrow(/Invalid File Location configuration/);
      });

      // Whitespace-only strings are now rejected by NonEmptyString pattern validation
      it('should reject file location config with whitespace fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: 'cloud_pull',
            isActive: true,
            targetEntityType: 'incident',
            dataSourceType: 'database',
            dataSourceConfig: mockDatabaseConfig,
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: mockUserId,
            updatedBy: mockUserId,
            isDeleted: false,
          },
        );

        const fileConfigWithWhitespace = {
          locationType: 's3' as const,
          bucket: 'my-bucket',
          path: '/data',
          fileNamingPattern: '   ', // Whitespace-only is now rejected by NonEmptyString pattern
          credentials: {
            accessKeyId: 'test-key',
            secretAccessKey: 'test-secret',
            region: 'us-west-2',
          },
        };

        // Whitespace-only strings are now rejected by schema pattern validation
        expect(() => {
          profile.updateDataSource(
            { dataSourceType: 'file_location', dataSourceConfig: fileConfigWithWhitespace },
            mockUserId,
          );
        }).toThrow(/Invalid File Location configuration/);
      });
    });
  });
});
