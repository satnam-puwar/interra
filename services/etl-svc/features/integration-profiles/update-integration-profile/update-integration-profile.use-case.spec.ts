import { describe, it, expect, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import type { IAuthorizationService } from '@intterra/authz';
import { UpdateIntegrationProfile, type Request, type Deps } from './update-integration-profile.use-case';
import {
  IntegrationProfile,
  type WebServiceConfig,
  type ScheduleConfig,
  type DatabaseConfig,
} from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  buildDatabaseProfileAttributes,
  buildEntityMetadata,
  createMockIntegrationProfileRepository,
  createMockAuthorizationService,
  createMockTemporalClient,
  buildMockedContextWithSpies,
  tenant1Id,
  user1Id,
} from '@tests/fixtures';

describe('UpdateIntegrationProfile Use Case', () => {
  let mockRepository: MockedObject<IIntegrationProfileRepository>;
  let mockAuthService: MockedObject<IAuthorizationService>;
  let mockTemporalClient: MockedObject<ITemporalClient>;
  let deps: Deps;
  let useCase: UpdateIntegrationProfile;
  let mockContext: Ctx;
  let existingProfile: IntegrationProfile;

  beforeEach(() => {
    existingProfile = IntegrationProfile.create(
      buildDatabaseProfileAttributes(tenant1Id, {
        isActive: false,
        profileName: 'Original Profile',
      }),
      buildEntityMetadata(user1Id),
    );

    mockRepository = createMockIntegrationProfileRepository();
    mockAuthService = createMockAuthorizationService();
    mockTemporalClient = createMockTemporalClient();

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      temporalClient: mockTemporalClient,
    };

    useCase = new UpdateIntegrationProfile(deps);

    mockContext = buildMockedContextWithSpies();
  });

  describe('handle', () => {
    it('should update profile name successfully', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Updated Profile Name',
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.profileName).toBe('Updated Profile Name');
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), tenant1Id);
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

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should deactivate an active profile and pause schedule', async () => {
      existingProfile.activate(user1Id);
      existingProfile.setScheduleId('schedule-123', user1Id);

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: false,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);
      mockTemporalClient.pauseSchedule.mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(false);
      expect(mockTemporalClient.pauseSchedule).toHaveBeenCalledWith('schedule-123');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should throw error if schedule pause fails', async () => {
      existingProfile.activate(user1Id);
      existingProfile.setScheduleId('schedule-123', user1Id);

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: false,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockTemporalClient.pauseSchedule.mockRejectedValue(new Error('Temporal unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to pause schedule');
      // Profile should NOT be saved if schedule operation fails
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should throw error if schedule unpause fails', async () => {
      existingProfile.deactivate(user1Id);
      existingProfile.setScheduleId('schedule-123', user1Id);
      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: true,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockTemporalClient.unpauseSchedule.mockRejectedValue(new Error('Temporal unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to unpause schedule');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should throw error if schedule creation fails', async () => {
      existingProfile.deactivate(user1Id);
      existingProfile.attributes.scheduleType = 'interval';
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: true,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockTemporalClient.createSchedule.mockRejectedValue(new Error('Temporal unavailable'));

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

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe('web_service');
      expect(result.profile.dataSourceConfig).toBeDefined();
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should throw BadValueError for invalid database config', async () => {
      const invalidConfig = {
        // Missing required fields like host, port, database, username, password, query/storedProcedure
        dbType: 'postgresql',
      } as DatabaseConfig;

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: 'database',
        dataSourceConfig: invalidConfig,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Invalid Database configuration');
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

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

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

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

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

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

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

      mockRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.findById).toHaveBeenCalled();
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Updated Name',
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow();
    });

    it('should not call Temporal when no schedule changes needed', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Simple Update',
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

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
