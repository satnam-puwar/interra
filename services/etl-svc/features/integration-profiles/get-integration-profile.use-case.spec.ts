import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import {
  GetIntegrationProfile,
  type Request,
  type Deps,
} from './get-integration-profile.use-case';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
} from '../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';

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
        scheduleType: ScheduleType.Interval,
        scheduleConfig: {
          intervalMinutes: 5,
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
      expect(result.profile.type).toBe(IntegrationProfileType.CloudPull);
      expect(result.profile.isActive).toBe(true);
      expect(result.profile.destinationService).toBe(DestinationService.Cad);
      expect(result.profile.dataSourceType).toBe(DataSourceType.Database);
      expect(mockRepository.findById).toHaveBeenCalledWith(
        expect.any(UUID),
        mockTenantId,
      );
    });

    it('should return profile with full cloud pull configuration', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dbConfig).toBeDefined();
      expect(result.profile.dbConfig?.host).toBe('localhost');
      expect(result.profile.scheduleType).toBe(ScheduleType.Interval);
      expect(result.profile.scheduleConfig?.intervalMinutes).toBe(5);
      expect(result.profile.workflowConfig).toBeDefined();
    });

    it('should return profile with web service config', async () => {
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

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe(DataSourceType.WebService);
      expect(result.profile.webServiceConfig).toBeDefined();
      expect(result.profile.webServiceConfig?.endpoint).toBe('https://api.example.com/data');
      expect(result.profile.dbConfig).toBeNull();
    });

    it('should return inactive profile', async () => {
      const inactiveProfile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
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
        {
          tenantId: mockTenantId,
          type: IntegrationProfileType.CloudPull,
          isActive: true,
          destinationService: DestinationService.Cad,
          profileName: 'ESRI Service Profile',
          dataSourceType: DataSourceType.ESRIService,
          esriConfig: {
            serviceUrl: 'https://services.arcgis.com/incidents',
            authType: 'token',
            credentials: {
              token: 'test-token',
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
        id: esriProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(esriProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.dataSourceType).toBe(DataSourceType.ESRIService);
      expect(result.profile.esriConfig).toBeDefined();
      expect(result.profile.esriConfig?.serviceUrl).toBe('https://services.arcgis.com/incidents');
    });

    it('should return correct tenant ID', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.profile.tenantId).toBe(mockTenantId.attributes.value);
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.get');
    });
  });
});
