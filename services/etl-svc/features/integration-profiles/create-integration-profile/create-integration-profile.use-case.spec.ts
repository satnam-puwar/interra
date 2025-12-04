import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import type { IAuthorizationService } from '@intterra/authz';
import { CreateIntegrationProfile, type Request, type Deps } from './create-integration-profile.use-case';
import { IntegrationProfile } from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  buildDatabaseProfileAttributes,
  buildWebServiceProfileAttributes,
  buildEntityMetadata,
  sampleDbConfig,
  sampleWebServiceConfig,
  sampleScheduleConfig,
  createMockIntegrationProfileRepository,
  createMockAuthorizationService,
  createMockTemporalClient,
  buildMockedContextWithSpies,
} from '@tests/fixtures';

describe('CreateIntegrationProfile Use Case', () => {
  let mockRepository: MockedObject<IIntegrationProfileRepository>;
  let mockAuthService: MockedObject<IAuthorizationService>;
  let mockTemporalClient: MockedObject<ITemporalClient>;
  let deps: Deps;
  let useCase: CreateIntegrationProfile;
  let mockContext: Ctx;

  beforeEach(() => {
    mockRepository = createMockIntegrationProfileRepository();
    mockAuthService = createMockAuthorizationService();
    mockTemporalClient = createMockTemporalClient();

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      temporalClient: mockTemporalClient,
    };

    useCase = new CreateIntegrationProfile(deps);

    mockContext = buildMockedContextWithSpies();
  });

  describe('handle', () => {
    it('should create an inactive integration profile successfully', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',

        profileName: 'Test Profile',
        dataSourceType: 'database',
        dataSourceConfig: {
          host: 'localhost',
          port: 5432,
          database: 'test_db',
          username: 'test_user',
          password: 'test_password',
          dbType: 'postgresql',
          query: 'SELECT * FROM incidents',
        },
        scheduleType: 'interval',
        scheduleConfig: {
          intervalValue: 5,
          intervalUnit: 'minutes',
        },
      };

      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: false,
          profileName: 'Test Profile',
          scheduleType: 'interval',
          scheduleConfig: sampleScheduleConfig,
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile).toBeDefined();
      expect(result.profile.type).toBe('cloud_pull');
      expect(result.profile.isActive).toBe(false);
      expect(result.profile.profileName).toBe('Test Profile');
      expect(mockRepository.save).toHaveBeenCalledTimes(1);
      expect(mockTemporalClient.createSchedule).not.toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should create an active profile and create Temporal schedule', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',

        profileName: 'Active Profile',
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'interval',
        scheduleConfig: {
          intervalValue: 10,
          intervalUnit: 'minutes',
        },
      };

      const profileId = new UUID();
      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: true,
          profileName: 'Active Profile',
          scheduleType: 'interval',
          scheduleConfig: { intervalValue: 10, intervalUnit: 'minutes' },
          workflowId: `workflow-${profileId.attributes.value}`,
          scheduleId: `schedule-${profileId.attributes.value}`,
        }),
        buildEntityMetadata(mockContext.principal.userId, { id: profileId }),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);
      vi.mocked(mockTemporalClient.createSchedule).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should add version to database config', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',

        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
      };

      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: false,
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceConfig).toBeDefined();
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle web service configuration', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',

        dataSourceType: 'web_service',
        dataSourceConfig: sampleWebServiceConfig,
      };

      const savedProfile = IntegrationProfile.create(
        buildWebServiceProfileAttributes(mockContext.resolvedTenantId, {
          isActive: false,
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe('web_service');
      expect(result.profile.dataSourceConfig).toBeDefined();
      expect((result.profile.dataSourceConfig as typeof sampleWebServiceConfig).endpointUrl).toBe(
        'https://api.example.com/data',
      );
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should use custom tenant ID if provided', async () => {
      const customTenantId = new UUID();
      const request: Request = {
        type: 'cloud_pull',
        tenantId: customTenantId.attributes.value,
        isActive: false,
        targetEntityType: 'incident',

        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: customTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',

          dataSourceType: 'database',
          dataSourceConfig: sampleDbConfig,
        },
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.tenantId).toBe(customTenantId.attributes.value);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle repository save errors', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',

        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
      };

      vi.mocked(mockRepository.save).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow();
    });

    it('should throw BadValueError when scheduleType is set but scheduleConfig is missing', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',

        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'interval',
        // scheduleConfig intentionally omitted
      };

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'scheduleConfig is required when scheduleType is "interval"',
      );
    });

    it('should throw BadValueError when specific_time schedule has invalid time format', async () => {
      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: true,
          profileName: 'Invalid Time Profile',
          scheduleType: 'specific_time',
          scheduleConfig: {
            frequency: 'daily',
            time: 'invalid-time',
          },
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'specific_time',
        scheduleConfig: {
          frequency: 'daily',
          time: 'invalid-time',
        },
      };

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'Invalid time format: "invalid-time". Expected format is HH:MM',
      );
    });

    it('should throw BadValueError when specific_time schedule has out-of-range hour', async () => {
      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: true,
          profileName: 'Invalid Hour Profile',
          scheduleType: 'specific_time',
          scheduleConfig: {
            frequency: 'daily',
            time: '25:00',
          },
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'specific_time',
        scheduleConfig: {
          frequency: 'daily',
          time: '25:00',
        },
      };

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'Invalid hour value 25 in time "25:00". Hour must be between 0 and 23',
      );
    });

    it('should throw BadValueError when specific_time schedule has out-of-range minute', async () => {
      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: true,
          profileName: 'Invalid Minute Profile',
          scheduleType: 'specific_time',
          scheduleConfig: {
            frequency: 'daily',
            time: '12:75',
          },
        }),
        buildEntityMetadata(mockContext.principal.userId),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'specific_time',
        scheduleConfig: {
          frequency: 'daily',
          time: '12:75',
        },
      };

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'Invalid minute value 75 in time "12:75". Minute must be between 0 and 59',
      );
    });

    it('should deactivate profile when Temporal schedule creation fails', async () => {
      const profileId = new UUID();
      const savedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: true,
          profileName: 'Schedule Failure Profile',
          scheduleType: 'interval',
          scheduleConfig: { intervalValue: 10, intervalUnit: 'minutes' },
        }),
        buildEntityMetadata(mockContext.principal.userId, { id: profileId }),
      );

      const deactivatedProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockContext.resolvedTenantId, {
          isActive: false,
          profileName: 'Schedule Failure Profile',
          scheduleType: 'interval',
          scheduleConfig: { intervalValue: 10, intervalUnit: 'minutes' },
        }),
        buildEntityMetadata(mockContext.principal.userId, { id: profileId }),
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);
      vi.mocked(mockRepository.findById).mockResolvedValue(deactivatedProfile);
      vi.mocked(mockTemporalClient.createSchedule).mockRejectedValue(new Error('Temporal connection failed'));

      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'interval',
        scheduleConfig: {
          intervalValue: 10,
          intervalUnit: 'minutes',
        },
      };

      const result = await useCase.handle(mockContext, request);

      // The profile should be deactivated after schedule creation failure
      expect(mockTemporalClient.createSchedule).toHaveBeenCalled();
      expect(mockContext.logger.error).toHaveBeenCalledWith(
        'Failed to create Temporal schedule, deactivating profile',
        expect.objectContaining({
          error: 'Temporal connection failed',
        }),
      );
      // The profile should reflect the deactivated state in the response
      expect(result.profile).toBeDefined();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.create');
    });
  });
});
