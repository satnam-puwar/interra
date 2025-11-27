import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  IntegrationProfile,
  IntegrationProfileType,
  TargetEntityType,
  DataSourceType,
  ScheduleType,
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
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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
      expect(profile.attributes.type).toBe(IntegrationProfileType.CloudPull);
      expect(profile.attributes.isActive).toBe(false);
      expect(profile.attributes.targetEntityType).toBe(TargetEntityType.Incident);
      expect(profile.attributes.shouldBatchEntities).toBe(false);
    });

    it('should create a profile with full cloud pull configuration', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: true,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
          profileName: 'Test Integration',
          dataSourceType: DataSourceType.Database,
          dbConfig: mockDatabaseConfig,
          scheduleType: ScheduleType.Interval,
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
      expect(profile.attributes.dataSourceType).toBe(DataSourceType.Database);
      expect(profile.attributes.dbConfig).toEqual(mockDatabaseConfig);
      expect(profile.attributes.scheduleType).toBe(ScheduleType.Interval);
      expect(profile.attributes.scheduleConfig).toEqual(mockScheduleConfig);
    });
  });

  describe('activate', () => {
    it('should activate an inactive profile', async () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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
          type: IntegrationProfileType.CloudPull,
          isActive: true,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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

  describe('setTemporalWorkflowId', () => {
    it('should set the temporal workflow ID', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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
      profile.setTemporalWorkflowId(workflowId, mockUserId);

      expect(profile.attributes.temporalWorkflowId).toBe(workflowId);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('setTemporalScheduleId', () => {
    it('should set the temporal schedule ID', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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
      profile.setTemporalScheduleId(scheduleId, mockUserId);

      expect(profile.attributes.temporalScheduleId).toBe(scheduleId);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('updateCloudPullSchedule', () => {
    it('should update schedule type and config', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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

      profile.updateCloudPullSchedule(ScheduleType.Interval, newScheduleConfig, mockUserId);

      expect(profile.attributes.scheduleType).toBe(ScheduleType.Interval);
      expect(profile.attributes.scheduleConfig).toEqual(newScheduleConfig);
      expect(profile.updatedBy).toBe(mockUserId);
    });
  });

  describe('updateDataSourceConfig', () => {
    it('should update database configuration', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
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

      profile.updateDataSourceConfig(DataSourceType.Database, mockDatabaseConfig, mockUserId);

      expect(profile.attributes.dataSourceType).toBe(DataSourceType.Database);
      expect(profile.attributes.dbConfig).toEqual(mockDatabaseConfig);
      expect(profile.attributes.webServiceConfig).toBeUndefined();
      expect(profile.attributes.esriConfig).toBeUndefined();
      expect(profile.attributes.fileLocationConfig).toBeUndefined();
      expect(profile.updatedBy).toBe(mockUserId);
    });

    it('should clear other data source configs when updating', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
          dataSourceType: DataSourceType.Database,
          dbConfig: mockDatabaseConfig,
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

      profile.updateDataSourceConfig(DataSourceType.WebService, webServiceConfig, mockUserId);

      expect(profile.attributes.dataSourceType).toBe(DataSourceType.WebService);
      expect(profile.attributes.webServiceConfig).toEqual(webServiceConfig);
    });
  });

  describe('getWorkflowConfig', () => {
    it('should generate workflow config with all profile details', () => {
      const profile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: true,
          targetEntityType: TargetEntityType.Incident,
          shouldBatchEntities: false,
          profileName: 'Test Profile',
          dataSourceType: DataSourceType.Database,
          dbConfig: mockDatabaseConfig,
          scheduleType: ScheduleType.Interval,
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
      expect(workflowConfig.profileType).toBe(IntegrationProfileType.CloudPull);
      expect(workflowConfig.tenantId).toBe(mockTenantId.attributes.value);
      expect(workflowConfig.targetEntityType).toBe(TargetEntityType.Incident);
      expect(workflowConfig.shouldBatchEntities).toBe(false);
      expect(workflowConfig.profileName).toBe('Test Profile');
      expect(workflowConfig.dataSourceType).toBe(DataSourceType.Database);
      expect(workflowConfig.dbConfig).toEqual(mockDatabaseConfig);
      expect(workflowConfig.scheduleType).toBe(ScheduleType.Interval);
      expect(workflowConfig.scheduleConfig).toEqual(mockScheduleConfig);
    });
  });

  describe('validation', () => {
    describe('Database configuration', () => {
      it('should accept database config with query', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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
          profile.updateDataSourceConfig(DataSourceType.Database, dbConfigWithQuery, mockUserId);
        }).not.toThrow();
        expect(profile.attributes.dbConfig).toEqual(dbConfigWithQuery);
      });

      it('should accept database config with storedProcedure', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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
          profile.updateDataSourceConfig(DataSourceType.Database, dbConfigWithStoredProc, mockUserId);
        }).not.toThrow();
        expect(profile.attributes.dbConfig).toEqual(dbConfigWithStoredProc);
      });

      it('should reject database config without query or storedProcedure', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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
        delete (invalidDbConfig as any).query;

        expect(() => {
          profile.updateDataSourceConfig(DataSourceType.Database, invalidDbConfig, mockUserId);
        }).toThrow('Invalid Database configuration: Either "query" or "storedProcedure" must be provided');
      });

      it('should reject database config with empty query and no storedProcedure', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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
          query: '   ', // Empty/whitespace only
        };

        expect(() => {
          profile.updateDataSourceConfig(DataSourceType.Database, invalidDbConfig, mockUserId);
        }).toThrow('Invalid Database configuration: Either "query" or "storedProcedure" must be provided');
      });
    });

    describe('File Location configuration', () => {
      it('should accept file location config with fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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
          profile.updateDataSourceConfig(DataSourceType.FileLocation, fileLocationConfig, mockUserId);
        }).not.toThrow();
        expect(profile.attributes.fileLocationConfig).toEqual(fileLocationConfig);
      });

      it('should reject file location config without fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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

        const invalidFileConfig = {
          locationType: 's3' as const,
          bucket: 'my-bucket',
          path: '/data',
          fileNamingPattern: undefined as unknown as string,
          credentials: {
            accessKeyId: 'test-key',
            secretAccessKey: 'test-secret',
            region: 'us-west-2',
          },
        };

        expect(() => {
          profile.updateDataSourceConfig(DataSourceType.FileLocation, invalidFileConfig, mockUserId);
        }).toThrow('Invalid File Location configuration: "fileNamingPattern" is required');
      });

      it('should reject file location config with empty fileNamingPattern', () => {
        const profile = IntegrationProfile.create(
          {
            tenantId: mockTenantId,
            type: IntegrationProfileType.CloudPull,
            isActive: true,
            targetEntityType: TargetEntityType.Incident,
            shouldBatchEntities: false,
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

        const invalidFileConfig = {
          locationType: 's3' as const,
          bucket: 'my-bucket',
          path: '/data',
          fileNamingPattern: '   ', // Empty/whitespace only
          credentials: {
            accessKeyId: 'test-key',
            secretAccessKey: 'test-secret',
            region: 'us-west-2',
          },
        };

        expect(() => {
          profile.updateDataSourceConfig(DataSourceType.FileLocation, invalidFileConfig, mockUserId);
        }).toThrow('Invalid File Location configuration: "fileNamingPattern" is required');
      });
    });
  });
});
