import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import { DeleteIntegrationProfile, type Request, type Deps } from './delete-integration-profile.use-case';
import { IntegrationProfile } from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  buildDatabaseProfileAttributes,
  buildWebServiceProfileAttributes,
  buildNoDataSourceProfileAttributes,
  buildEntityMetadata,
} from '@tests/fixtures/profile-fixtures';

describe('DeleteIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: ITemporalClient;
  let deps: Deps;
  let useCase: DeleteIntegrationProfile;
  let mockContext: Ctx;
  let mockProfile: IntegrationProfile;
  let mockTenantId: UUID;
  let mockUserId: UUID;

  beforeEach(() => {
    mockTenantId = new UUID();
    mockUserId = new UUID();

    mockProfile = IntegrationProfile.create(
      buildDatabaseProfileAttributes(mockTenantId, {
        isActive: true,
        profileName: 'Test Profile',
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

    useCase = new DeleteIntegrationProfile(deps);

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
    it('should delete an integration profile successfully', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), mockTenantId);
      expect(mockRepository.save).toHaveBeenCalledWith(expect.any(Object));
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should delete Temporal schedule if profile has one', async () => {
      mockProfile.setScheduleId('schedule-123', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.deleteSchedule).mockResolvedValue();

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

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).not.toHaveBeenCalled();
    });

    it('should continue deletion if Temporal schedule deletion fails', async () => {
      mockProfile.setScheduleId('schedule-456', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.deleteSchedule).mockRejectedValue(new Error('Temporal service unavailable'));

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockContext.logger.error).toHaveBeenCalledWith('Failed to delete Temporal schedule', expect.any(Object));
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository find errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockRejectedValue(new Error('Database connection error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to find profile');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository delete errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockRejectedValue(new Error('Delete constraint violation'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to delete profile');
    });

    it('should delete inactive profile', async () => {
      const inactiveProfile = IntegrationProfile.create(
        buildNoDataSourceProfileAttributes(mockTenantId, { isActive: false }),
        buildEntityMetadata(mockUserId),
      );

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(inactiveProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should add event log with correct details', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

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
        buildWebServiceProfileAttributes(mockTenantId, {
          isActive: true,
          profileName: 'Web Service Profile',
        }),
        buildEntityMetadata(mockUserId),
      );

      const request: Request = {
        id: webServiceProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(webServiceProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle profile with both workflow and schedule IDs', async () => {
      mockProfile.setWorkflowId('workflow-789', mockUserId);
      mockProfile.setScheduleId('schedule-789', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.deleteSchedule).mockResolvedValue();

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
