import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import { GetIntegrationProfile, type Request, type Deps } from './get-integration-profile.use-case';
import {
  IntegrationProfile,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
} from '../../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildDatabaseProfileAttributes,
  buildWebServiceProfileAttributes,
  buildEsriProfileAttributes,
  buildNoDataSourceProfileAttributes,
  buildEntityMetadata,
} from '@tests/fixtures/profile-fixtures';

describe('GetIntegrationProfile Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let deps: Deps;
  let useCase: GetIntegrationProfile;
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
        scheduleType: 'interval',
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

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
    };

    useCase = new GetIntegrationProfile(deps);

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
    it('should retrieve an integration profile successfully', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile).toBeDefined();
      expect(result.profile.id).toBe(mockProfile.id.attributes.value);
      expect(result.profile.profileName).toBe('Test Profile');
      expect(result.profile.type).toBe('cloud_pull');
      expect(result.profile.isActive).toBe(true);
      expect(result.profile.targetEntityType).toBe('incident');
      expect(result.profile.dataSourceType).toBe('database');
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), mockTenantId);
    });

    it('should return profile with full cloud pull configuration', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceConfig).toBeDefined();
      expect((result.profile.dataSourceConfig as DatabaseConfig).host).toBe('localhost');
      expect(result.profile.scheduleType).toBe('interval');
      expect(result.profile.scheduleConfig?.intervalValue).toBe(5);
      expect(result.profile.scheduleConfig?.intervalUnit).toBe('minutes');
      expect(result.profile.workflowConfig).toBeDefined();
    });

    it('should return profile with web service config', async () => {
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

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe('web_service');
      expect(result.profile.dataSourceConfig).toBeDefined();
      expect((result.profile.dataSourceConfig as WebServiceConfig).endpointUrl).toBe('https://api.example.com/data');
    });

    it('should return inactive profile', async () => {
      const inactiveProfile = IntegrationProfile.create(
        buildDatabaseProfileAttributes(mockTenantId, { isActive: false }),
        buildEntityMetadata(mockUserId),
      );

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(inactiveProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.isActive).toBe(false);
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockRepository.findById).toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to find profile');
    });

    it('should format dates as ISO strings', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.createdAt).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
      expect(result.profile.updatedAt).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it('should return profile with ESRI config', async () => {
      const esriProfile = IntegrationProfile.create(
        buildEsriProfileAttributes(mockTenantId, {
          isActive: true,
          profileName: 'ESRI Service Profile',
        }),
        buildEntityMetadata(mockUserId),
      );

      const request: Request = {
        id: esriProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(esriProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe('esri_service');
      expect(result.profile.dataSourceConfig).toBeDefined();
      expect((result.profile.dataSourceConfig as ESRIConfig).serviceUrl).toBe(
        'https://services.arcgis.com/layer/FeatureServer',
      );
    });

    it('should return correct tenant ID', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.tenantId).toBe(mockTenantId.attributes.value);
    });

    it('should return null workflowConfig when dataSourceType is undefined', async () => {
      const profileWithoutDataSource = IntegrationProfile.create(
        buildNoDataSourceProfileAttributes(mockTenantId, {
          isActive: false,
          profileName: 'No Data Source Profile',
        }),
        buildEntityMetadata(mockUserId),
      );

      const request: Request = {
        id: profileWithoutDataSource.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(profileWithoutDataSource);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.workflowConfig).toBeNull();
      expect(result.profile.dataSourceType).toBeNull();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.get');
    });
  });
});
