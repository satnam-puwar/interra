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
import type { IJobScheduler } from '@domain/ports/job-scheduler.port';
import {
  buildDatabaseProfileAttributes,
  buildEntityMetadata,
  createMockIntegrationProfileRepository,
  createMockAuthorizationService,
  createMockJobScheduler,
  buildMockedContextWithSpies,
  tenant1Id,
  user1Id,
} from '@tests/fixtures';

describe('UpdateIntegrationProfile Use Case', () => {
  let mockRepository: MockedObject<IIntegrationProfileRepository>;
  let mockAuthService: MockedObject<IAuthorizationService>;
  let mockJobScheduler: MockedObject<IJobScheduler>;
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
    mockJobScheduler = createMockJobScheduler();

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      jobScheduler: mockJobScheduler,
    };

    useCase = new UpdateIntegrationProfile(deps);

    mockContext = buildMockedContextWithSpies();
  });

  describe('handle', () => {
    it('should update profile name successfully', async () => {
      const request: Request = {
        id: existingProfile.id,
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
        id: existingProfile.id,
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
        id: existingProfile.id,
        isActive: false,
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);
      mockJobScheduler.pauseSchedule.mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(false);
      expect(mockJobScheduler.pauseSchedule).toHaveBeenCalledWith('schedule-123');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should update data source configuration with valid config', async () => {
      const newWebServiceConfig: WebServiceConfig = {
        endpointUrl: 'https://new-api.example.com/data',
        serviceType: 'rest',
        authMethod: 'none',
      };

      const request: Request = {
        id: existingProfile.id,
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
        id: existingProfile.id,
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
        id: existingProfile.id,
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
        id: existingProfile.id,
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
        id: existingProfile.id,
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
        id: new UUID(),
        profileName: 'Non-existent Profile',
      };

      mockRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.findById).toHaveBeenCalled();
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      const request: Request = {
        id: existingProfile.id,
        profileName: 'Updated Name',
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow();
    });

    it('should not call job scheduler when no schedule changes needed', async () => {
      const request: Request = {
        id: existingProfile.id,
        profileName: 'Simple Update',
      };

      mockRepository.findById.mockResolvedValue(existingProfile);
      mockRepository.save.mockResolvedValue(existingProfile);

      await useCase.handle(mockContext, request);

      expect(mockJobScheduler.createSchedule).not.toHaveBeenCalled();
      expect(mockJobScheduler.pauseSchedule).not.toHaveBeenCalled();
      expect(mockJobScheduler.unpauseSchedule).not.toHaveBeenCalled();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.update');
    });
  });
});
