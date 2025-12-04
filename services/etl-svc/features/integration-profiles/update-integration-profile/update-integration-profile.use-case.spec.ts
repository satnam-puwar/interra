import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { UpdateIntegrationProfile, type Request, type Deps } from './update-integration-profile.use-case';
import {
  IntegrationProfile,
  type WebServiceConfig,
  type ScheduleConfig,
} from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import { buildDatabaseProfileAttributes, buildEntityMetadata } from '@tests/fixtures/profile-fixtures';
import type { DatabaseConfig } from '../../../domain/entities/integration-profile.entity';

describe('UpdateIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: ITemporalClient;
  let deps: Deps;
  let useCase: UpdateIntegrationProfile;
  let mockContext: Ctx;
  let existingProfile: IntegrationProfile;
  let mockTenantId: UUID;
  let mockUserId: UUID;

  beforeEach(() => {
    mockTenantId = new UUID();
    mockUserId = new UUID();

    existingProfile = IntegrationProfile.create(
      buildDatabaseProfileAttributes(mockTenantId, {
        isActive: false,
        profileName: 'Original Profile',
      }),
      buildEntityMetadata(mockUserId),
    );

    mockRepository = {
      save: vi.fn(),
      findById: vi.fn(),
      findMany: vi.fn(),
    } as unknown as IIntegrationProfileRepository;

    mockAuthService = {
      enforceOrThrow: vi.fn(),
    } as unknown as IAuthorizationService;

    mockTemporalClient = {
      createSchedule: vi.fn(),
      pauseSchedule: vi.fn(),
      unpauseSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      executeWorkflow: vi.fn(),
    } as unknown as ITemporalClient;

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      temporalClient: mockTemporalClient,
    };

    useCase = new UpdateIntegrationProfile(deps);

    mockContext = {
      principal: {
        userId: mockUserId,
        tenantId: mockTenantId,
        roles: [],
        permissions: [],
      },
      resolvedTenantId: mockTenantId,
      logger: {
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
        debug: vi.fn(),
      },
      events: {
        add: vi.fn(),
      },
    } as unknown as Ctx;
  });

  describe('handle', () => {
    it('should update profile name successfully', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Updated Profile Name',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.profileName).toBe('Updated Profile Name');
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), mockTenantId);
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should activate an inactive profile', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: true,
      };

      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should deactivate an active profile and pause schedule', async () => {
      existingProfile.activate(mockUserId);
      existingProfile.setScheduleId('schedule-123', mockUserId);

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: false,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);
      vi.mocked(mockTemporalClient.pauseSchedule).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(false);
      expect(mockTemporalClient.pauseSchedule).toHaveBeenCalledWith('schedule-123');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should throw error if schedule pause fails', async () => {
      existingProfile.activate(mockUserId);
      existingProfile.setScheduleId('schedule-123', mockUserId);

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: false,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockTemporalClient.pauseSchedule).mockRejectedValue(new Error('Temporal unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to pause schedule');
      // Profile should NOT be saved if schedule operation fails
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should throw error if schedule unpause fails', async () => {
      existingProfile.deactivate(mockUserId);
      existingProfile.setScheduleId('schedule-123', mockUserId);
      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: true,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockTemporalClient.unpauseSchedule).mockRejectedValue(new Error('Temporal unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to unpause schedule');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should throw error if schedule creation fails', async () => {
      existingProfile.deactivate(mockUserId);
      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: true,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockTemporalClient.createSchedule).mockRejectedValue(new Error('Temporal unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to create schedule');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should update data source configuration with valid config', async () => {
      const newWebServiceConfig: WebServiceConfig = {
        endpointUrl: 'https://new-api.example.com/data',
        serviceType: 'rest',
        authMethod: 'none',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: 'web_service',
        dataSourceConfig: newWebServiceConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe('web_service');
      expect(result.profile.dataSourceConfig).toBeDefined();
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should throw BadValueError for invalid database config', async () => {
      const invalidConfig = {
        // Missing required fields like host, port, database, username, password, query/storedProcedure
        dbType: 'postgresql',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: 'database',
        dataSourceConfig: invalidConfig as unknown as DatabaseConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Invalid database configuration');
    });

    it('should throw BadValueError for invalid web service config', async () => {
      const invalidConfig = {
        // Missing required fields
        timeout: 30000,
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: 'web_service',
        dataSourceConfig: invalidConfig as unknown as WebServiceConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Invalid web service configuration');
    });

    it('should throw BadValueError for mismatched config type', async () => {
      // Passing a database-like config for web_service type
      const mismatchedConfig = {
        dbType: 'postgresql',
        host: 'localhost',
        port: 5432,
        database: 'test',
        username: 'user',
        password: 'pass',
        query: 'SELECT 1',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: 'web_service',
        dataSourceConfig: mismatchedConfig as unknown as WebServiceConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Invalid web service configuration');
    });

    it('should update schedule configuration', async () => {
      const newScheduleConfig: ScheduleConfig = {
        intervalValue: 10,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        scheduleType: 'interval',
        scheduleConfig: newScheduleConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.scheduleType).toBe('interval');
      expect(result.profile.scheduleConfig?.intervalValue).toBe(10);
      expect(result.profile.scheduleConfig?.intervalUnit).toBe('minutes');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should update destination service', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        targetEntityType: 'incident',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.targetEntityType).toBe('incident');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle multiple field updates', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Multi-Update Profile',
        isActive: true,
        targetEntityType: 'incident',
      };

      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.profileName).toBe('Multi-Update Profile');
      expect(result.profile.isActive).toBe(true);
      expect(result.profile.targetEntityType).toBe('incident');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
        profileName: 'Non-existent Profile',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.findById).toHaveBeenCalled();
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Updated Name',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow();
    });

    it('should not call Temporal when no schedule changes needed', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Simple Update',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      await useCase.handle(mockContext, request);

      expect(mockTemporalClient.createSchedule).not.toHaveBeenCalled();
      expect(mockTemporalClient.pauseSchedule).not.toHaveBeenCalled();
      expect(mockTemporalClient.unpauseSchedule).not.toHaveBeenCalled();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.update');
    });
  });
});
