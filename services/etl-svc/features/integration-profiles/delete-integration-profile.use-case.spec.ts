import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import {
  DeleteIntegrationProfile,
  type Request,
  type Deps,
} from './delete-integration-profile.use-case';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
} from '../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

describe('DeleteIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: TemporalClientService;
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
      {
        tenantId: mockTenantId,
        type: IntegrationProfileType.CloudPull,
        isActive: true,
        destinationService: DestinationService.Cad,
        profileName: 'Test Profile',
        dataSourceType: DataSourceType.Database,
        dbConfig: {
          host: 'localhost',
          port: 5432,
          database: 'test_db',
          username: 'test_user',
          password: 'test_password',
          dbType: 'postgresql',
          query: 'SELECT * FROM incidents',
          version: 1,
        },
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

    mockRepository = {
      save: vi.fn(),
      findById: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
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
    } as unknown as TemporalClientService;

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
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.findById).toHaveBeenCalledWith(
        expect.any(UUID),
        mockTenantId,
      );
      expect(mockRepository.delete).toHaveBeenCalledWith(
        expect.any(UUID),
        mockTenantId,
        mockUserId,
      );
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should delete Temporal schedule if profile has one', async () => {
      mockProfile.setTemporalScheduleId('schedule-123', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);
      vi.mocked(mockTemporalClient.deleteSchedule).mockResolvedValue(undefined);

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
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).not.toHaveBeenCalled();
    });

    it('should continue deletion if Temporal schedule deletion fails', async () => {
      mockProfile.setTemporalScheduleId('schedule-456', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);
      vi.mocked(mockTemporalClient.deleteSchedule).mockRejectedValue(
        new Error('Temporal service unavailable'),
      );

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.delete).toHaveBeenCalled();
      expect(mockContext.logger.error).toHaveBeenCalledWith(
        'Failed to delete Temporal schedule',
        expect.any(Object),
      );
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.delete).not.toHaveBeenCalled();
    });

    it('should handle repository find errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockRejectedValue(new Error('Database connection error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to find profile');
      expect(mockRepository.delete).not.toHaveBeenCalled();
    });

    it('should handle repository delete errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.delete).mockRejectedValue(new Error('Delete constraint violation'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to delete profile');
    });

    it('should delete inactive profile', async () => {
      const inactiveProfile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: false,
          destinationService: DestinationService.Cad,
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

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(inactiveProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.delete).toHaveBeenCalled();
    });

    it('should add event log with correct details', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);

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
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: true,
          destinationService: DestinationService.Cad,
          profileName: 'Web Service Profile',
          dataSourceType: DataSourceType.WebService,
          webServiceConfig: {
            endpoint: 'https://api.example.com/data',
            method: 'GET',
            credentials: {
              apiKey: 'test-key',
              version: 1,
            },
            version: 1,
          },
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

      const request: Request = {
        id: webServiceProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(webServiceProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockRepository.delete).toHaveBeenCalled();
    });

    it('should handle profile with both workflow and schedule IDs', async () => {
      mockProfile.setTemporalWorkflowId('workflow-789', mockUserId);
      mockProfile.setTemporalScheduleId('schedule-789', mockUserId);

      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockRepository.delete).mockResolvedValue(undefined);
      vi.mocked(mockTemporalClient.deleteSchedule).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.success).toBe(true);
      expect(mockTemporalClient.deleteSchedule).toHaveBeenCalledWith('schedule-789');
      expect(mockRepository.delete).toHaveBeenCalled();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.delete');
    });
  });
});
