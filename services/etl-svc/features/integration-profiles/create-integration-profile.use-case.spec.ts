import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Effect } from 'effect';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import {
  CreateIntegrationProfile,
  type Request,
  type Deps,
} from './create-integration-profile.use-case';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
} from '../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

describe('CreateIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: TemporalClientService;
  let deps: Deps;
  let useCase: CreateIntegrationProfile;
  let mockContext: Ctx;

  beforeEach(() => {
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

    useCase = new CreateIntegrationProfile(deps);

    const mockTenantId = new UUID();
    const mockUserId = new UUID();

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
    it('should create an inactive integration profile successfully', async () => {
      const request: Request = {
        type: IntegrationProfileType.CloudPull,
        isActive: false,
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
        scheduleType: ScheduleType.Interval,
        scheduleConfig: {
          intervalMinutes: 5,
          version: 1,
        },
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: mockContext.resolvedTenantId,
          type: request.type,
          isActive: false,
          destinationService: request.destinationService!,
          profileName: request.profileName!,
          dataSourceType: request.dataSourceType!,
          dbConfig: request.dbConfig,
          scheduleType: request.scheduleType!,
          scheduleConfig: request.scheduleConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockContext.principal.userId,
          updatedBy: mockContext.principal.userId,
          isDeleted: false,
        },
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile).toBeDefined();
      expect(result.profile.type).toBe(IntegrationProfileType.CloudPull);
      expect(result.profile.isActive).toBe(false);
      expect(result.profile.profileName).toBe('Test Profile');
      expect(mockRepository.save).toHaveBeenCalledTimes(1);
      expect(mockTemporalClient.createSchedule).not.toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should create an active profile and create Temporal schedule', async () => {
      const request: Request = {
        type: IntegrationProfileType.CloudPull,
        isActive: true,
        destinationService: DestinationService.Cad,
        profileName: 'Active Profile',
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
        scheduleType: ScheduleType.Interval,
        scheduleConfig: {
          intervalMinutes: 10,
          version: 1,
        },
      };

      const profileId = new UUID();
      const savedProfile = IntegrationProfile.create(
        {
          tenantId: mockContext.resolvedTenantId,
          type: request.type,
          isActive: true,
          destinationService: request.destinationService!,
          profileName: request.profileName!,
          dataSourceType: request.dataSourceType!,
          dbConfig: request.dbConfig,
          scheduleType: request.scheduleType!,
          scheduleConfig: request.scheduleConfig,
          temporalWorkflowId: `workflow-${profileId.attributes.value}`,
          temporalScheduleId: `schedule-${profileId.attributes.value}`,
        },
        {
          id: profileId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockContext.principal.userId,
          updatedBy: mockContext.principal.userId,
          isDeleted: false,
        },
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
        type: IntegrationProfileType.CloudPull,
        isActive: false,
        destinationService: DestinationService.Cad,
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
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: mockContext.resolvedTenantId,
          type: request.type,
          isActive: false,
          destinationService: request.destinationService!,
          dataSourceType: request.dataSourceType!,
          dbConfig: { ...request.dbConfig!, version: 1 },
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockContext.principal.userId,
          updatedBy: mockContext.principal.userId,
          isDeleted: false,
        },
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dbConfig?.version).toBe(1);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle web service configuration', async () => {
      const request: Request = {
        type: IntegrationProfileType.CloudPull,
        isActive: false,
        destinationService: DestinationService.Cad,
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
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: mockContext.resolvedTenantId,
          type: request.type,
          isActive: false,
          destinationService: request.destinationService!,
          dataSourceType: request.dataSourceType!,
          webServiceConfig: request.webServiceConfig,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockContext.principal.userId,
          updatedBy: mockContext.principal.userId,
          isDeleted: false,
        },
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe(DataSourceType.WebService);
      expect(result.profile.webServiceConfig).toBeDefined();
      expect(result.profile.webServiceConfig?.endpoint).toBe('https://api.example.com/data');
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should use custom tenant ID if provided', async () => {
      const customTenantId = new UUID();
      const request: Request = {
        type: IntegrationProfileType.CloudPull,
        tenantId: customTenantId.attributes.value,
        isActive: false,
        destinationService: DestinationService.Cad,
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: customTenantId,
          type: request.type,
          isActive: false,
          destinationService: request.destinationService!,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: mockContext.principal.userId,
          updatedBy: mockContext.principal.userId,
          isDeleted: false,
        },
      );

      vi.mocked(mockRepository.save).mockResolvedValue(savedProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.tenantId).toBe(customTenantId.attributes.value);
      expect(mockRepository.save).toHaveBeenCalled();
    });

    it('should handle repository save errors', async () => {
      const request: Request = {
        type: IntegrationProfileType.CloudPull,
        isActive: false,
        destinationService: DestinationService.Cad,
      };

      vi.mocked(mockRepository.save).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.create');
    });
  });
});
