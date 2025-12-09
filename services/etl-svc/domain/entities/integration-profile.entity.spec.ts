import { describe, it, expect, beforeAll } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  IntegrationProfile,
  type DatabaseConfig,
  type ScheduleConfig,
  type WebServiceConfig,
} from './integration-profile.entity';
import { createTypeBoxValidators } from '@src/validation/create-typebox-validators';

// Register TypeBox format validators for Value.Check() to work with format validations
beforeAll(() => {
  createTypeBoxValidators();
});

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

    it('should throw BadValueError when interval config is missing required fields', () => {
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

      // Missing intervalValue and intervalUnit
      const invalidConfig: ScheduleConfig = {
        time: '10:00',
      };

      expect(() => profile.updateSchedule('interval', invalidConfig, mockUserId)).toThrow('Invalid interval schedule');
    });

    it('should throw BadValueError when specific_time config is missing required fields', () => {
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

      // Missing time and frequency
      const invalidConfig: ScheduleConfig = {
        intervalValue: 10,
        intervalUnit: 'minutes',
      };

      expect(() => profile.updateSchedule('specific_time', invalidConfig, mockUserId)).toThrow(
        'Invalid specific_time schedule',
      );
    });

    it('should throw BadValueError when one_time config is missing scheduledAt', () => {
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

      // Missing scheduledAt
      const invalidConfig: ScheduleConfig = {
        intervalValue: 10,
      };

      expect(() => profile.updateSchedule('one_time', invalidConfig, mockUserId)).toThrow('Invalid one_time schedule');
    });

    it('should accept valid specific_time config', () => {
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

      const validConfig: ScheduleConfig = {
        time: '10:30',
        frequency: 'daily',
      };

      profile.updateSchedule('specific_time', validConfig, mockUserId);

      expect(profile.attributes.scheduleType).toBe('specific_time');
      expect(profile.attributes.scheduleConfig).toEqual(validConfig);
    });

    it('should accept valid one_time config', () => {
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

      const validConfig: ScheduleConfig = {
        scheduledAt: '2025-12-25T10:00:00Z',
      };

      profile.updateSchedule('one_time', validConfig, mockUserId);

      expect(profile.attributes.scheduleType).toBe('one_time');
      expect(profile.attributes.scheduleConfig).toEqual(validConfig);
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

      profile.updateDataSource('database', newDbConfig, mockUserId);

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

      profile.updateDataSource('web_service', webServiceConfig, mockUserId);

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
});
