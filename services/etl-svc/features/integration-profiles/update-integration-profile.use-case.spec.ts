import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { UpdateIntegrationProfile, type Request, type Deps } from './update-integration-profile.use-case';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
  type WebServiceConfig,
  type ScheduleConfig,
} from '../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

describe('UpdateIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: TemporalClientService;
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
      {
        tenantId: mockTenantId,
        type: IntegrationProfileType.CloudPull,
        isActive: false,
        destinationService: DestinationService.Cad,
        profileName: 'Original Profile',
        dataSourceType: DataSourceType.Database,
        dbConfig: {
          host: 'localhost',
          port: 5432,
          database: 'test_db',
          username: 'test_user',
          password: 'test_password',
          dbType: 'postgresql',
          query: 'SELECT * FROM incidents',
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

      existingProfile.attributes.scheduleType = ScheduleType.Interval;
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

    it('should deactivate an active profile', async () => {
      existingProfile.activate(mockUserId);
      existingProfile.setTemporalScheduleId('schedule-123', mockUserId);

      const request: Request = {
        id: existingProfile.id.attributes.value,
        isActive: false,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);
      vi.mocked(mockTemporalClient.pauseSchedule).mockResolvedValue(undefined);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(false);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should update data source configuration', async () => {
      const newWebServiceConfig: WebServiceConfig = {
        endpointUrl: 'https://new-api.example.com/data',
        serviceType: 'rest',
        authMethod: 'none',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        dataSourceType: DataSourceType.WebService,
        webServiceConfig: newWebServiceConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe(DataSourceType.WebService);
      expect(result.profile.webServiceConfig).toBeDefined();
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should update schedule configuration', async () => {
      const newScheduleConfig: ScheduleConfig = {
        intervalValue: 10,
        intervalUnit: 'minutes',
      };

      const request: Request = {
        id: existingProfile.id.attributes.value,
        scheduleType: ScheduleType.Interval,
        scheduleConfig: newScheduleConfig,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.scheduleType).toBe(ScheduleType.Interval);
      expect(result.profile.scheduleConfig?.intervalValue).toBe(10);
      expect(result.profile.scheduleConfig?.intervalUnit).toBe('minutes');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should update destination service', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        destinationService: DestinationService.Incident,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.destinationService).toBe(DestinationService.Incident);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle multiple field updates', async () => {
      const request: Request = {
        id: existingProfile.id.attributes.value,
        profileName: 'Multi-Update Profile',
        isActive: true,
        destinationService: DestinationService.Incident,
      };

      existingProfile.attributes.scheduleType = ScheduleType.Interval;
      existingProfile.attributes.scheduleConfig = {
        intervalValue: 5,
        intervalUnit: 'minutes',
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(existingProfile);
      vi.mocked(mockRepository.save).mockResolvedValue(existingProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.profileName).toBe('Multi-Update Profile');
      expect(result.profile.isActive).toBe(true);
      expect(result.profile.destinationService).toBe(DestinationService.Incident);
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
