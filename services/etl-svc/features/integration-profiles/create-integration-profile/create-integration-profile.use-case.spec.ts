import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { CreateIntegrationProfile, type Request, type Deps } from './create-integration-profile.use-case';
import { IntegrationProfile } from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  buildDatabaseProfileAttributes,
  buildWebServiceProfileAttributes,
  buildEntityMetadata,
  sampleDbConfig,
  sampleWebServiceConfig,
  sampleScheduleConfig,
} from '@tests/fixtures/profile-fixtures';

describe('CreateIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: ITemporalClient;
  let deps: Deps;
  let useCase: CreateIntegrationProfile;
  let mockContext: Ctx;

  beforeEach(() => {
    mockRepository = {
      save: vi.fn(),
      findById: vi.fn(),
      findMany: vi.fn(),
    } as unknown as IIntegrationProfileRepository;

    mockAuthService = {
      enforceOrThrow: vi.fn(),
    } as unknown as IAuthorizationService;

    mockTemporalClient = {
      connect: vi.fn(),
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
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
        type: 'cloud_pull',
        isActive: false,
        targetEntityType: 'incident',
        shouldBatchEntities: false,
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
        shouldBatchEntities: false,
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
        shouldBatchEntities: false,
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
        shouldBatchEntities: false,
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
        shouldBatchEntities: false,
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
      };

      const savedProfile = IntegrationProfile.create(
        {
          tenantId: customTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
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
        shouldBatchEntities: false,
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
        shouldBatchEntities: false,
        dataSourceType: 'database',
        dataSourceConfig: sampleDbConfig,
        scheduleType: 'interval',
        // scheduleConfig intentionally omitted
      };

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'scheduleConfig is required when scheduleType is "interval"',
      );
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.create');
    });
  });
});
