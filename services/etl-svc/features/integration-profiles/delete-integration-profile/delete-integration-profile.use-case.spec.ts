import { describe, it, expect, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import type { IAuthorizationService } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { DeleteIntegrationProfile, type Request, type Deps } from './delete-integration-profile.use-case';
import { IntegrationProfile } from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  buildDatabaseProfileAttributes,
  buildWebServiceProfileAttributes,
  buildNoDataSourceProfileAttributes,
  buildEntityMetadata,
  createMockIntegrationProfileRepository,
  createMockAuthorizationService,
  createMockTemporalClient,
  buildMockedContextWithSpies,
  tenant1Id,
  user1Id,
} from '@tests/fixtures';

describe('DeleteIntegrationProfile Use Case', () => {
  let mockRepository: MockedObject<IIntegrationProfileRepository>;
  let mockAuthService: MockedObject<IAuthorizationService>;
  let mockTemporalClient: MockedObject<ITemporalClient>;
  let deps: Deps;
  let useCase: DeleteIntegrationProfile;
  let mockContext: Ctx;
  let mockProfile: IntegrationProfile;

  beforeEach(() => {
    mockProfile = IntegrationProfile.create(
      buildDatabaseProfileAttributes(tenant1Id, {
        isActive: true,
        profileName: 'Test Profile',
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

    useCase = new DeleteIntegrationProfile(deps);

    mockContext = buildMockedContextWithSpies();
  });

  describe('handle', () => {
    it('should delete an integration profile successfully', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), tenant1Id);
      expect(mockRepository.save).toHaveBeenCalledWith(expect.any(Object));
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should delete Temporal schedule if profile has one', async () => {
      mockProfile.setScheduleId('schedule-123', user1Id);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);
      mockTemporalClient.deleteSchedule.mockResolvedValue();

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).toHaveBeenCalledWith('schedule-123');
      expect(mockContext.logger.info).toHaveBeenCalledWith(
        'Deleted Temporal schedule',
        expect.objectContaining({ scheduleId: 'schedule-123' }),
      );
    });

    it('should not call Temporal delete if profile has no schedule', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).not.toHaveBeenCalled();
    });

    it('should continue deletion if Temporal schedule deletion fails', async () => {
      mockProfile.setScheduleId('schedule-456', user1Id);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);
      mockTemporalClient.deleteSchedule.mockRejectedValue(new Error('Temporal service unavailable'));

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockContext.logger.error).toHaveBeenCalledWith('Failed to delete Temporal schedule', expect.any(Object));
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
      };

      mockRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository find errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockRejectedValue(new Error('Database connection error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to find profile');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository delete errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockRejectedValue(new Error('Delete constraint violation'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to delete profile');
    });

    it('should delete inactive profile', async () => {
      const inactiveProfile = IntegrationProfile.create(
        buildNoDataSourceProfileAttributes(tenant1Id, { isActive: false }),
        buildEntityMetadata(user1Id),
      );

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(inactiveProfile);
      mockRepository.save.mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should add event log with correct details', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);

      await useCase.handle(mockContext, request);

      expect(mockContext.events.add).toHaveBeenCalledWith(
        'integration-profile.delete',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          profileName: 'Test Profile',
          temporalScheduleDeleted: false,
        }),
      );
    });

    it('should delete profile with web service config', async () => {
      const webServiceProfile = IntegrationProfile.create(
        buildWebServiceProfileAttributes(tenant1Id, {
          isActive: true,
          profileName: 'Web Service Profile',
        }),
        buildEntityMetadata(user1Id),
      );

      const request: Request = {
        id: webServiceProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(webServiceProfile);
      mockRepository.save.mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle profile with both workflow and schedule IDs', async () => {
      mockProfile.setWorkflowId('workflow-789', user1Id);
      mockProfile.setScheduleId('schedule-789', user1Id);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockRepository.save.mockResolvedValue(mockProfile);
      mockTemporalClient.deleteSchedule.mockResolvedValue();

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).toHaveBeenCalledWith('schedule-789');
      expect(mockRepository.save).toHaveBeenCalled();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.delete');
    });
  });
});
