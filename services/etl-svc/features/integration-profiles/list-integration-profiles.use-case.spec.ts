import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { ListIntegrationProfiles, type Request, type Deps } from './list-integration-profiles.use-case';
import { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';

describe('ListIntegrationProfiles Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let deps: Deps;
  let useCase: ListIntegrationProfiles;
  let mockContext: Ctx;
  let mockTenantId: UUID;
  let mockUserId: UUID;
  let mockProfiles: IntegrationProfile[];

  beforeEach(() => {
    mockTenantId = new UUID();
    mockUserId = new UUID();

    // Create multiple mock profiles
    mockProfiles = [
      IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
          profileName: 'Active CAD Profile',
          dataSourceType: 'database',
          dbConfig: {
            host: 'localhost',
            port: 5432,
            database: 'cad_db',
            username: 'user1',
            password: 'pass1',
            dbType: 'postgresql',
            query: 'SELECT * FROM cad_incidents',
          },
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-01-01'),
          updatedAt: new Date('2025-01-02'),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      ),
      IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
          profileName: 'Inactive Incident Profile',
          dataSourceType: 'web_service',
          webServiceConfig: {
            endpointUrl: 'https://api.example.com/incidents',
            serviceType: 'rest',
            authMethod: 'apiKey',
            credentials: { apiKey: 'key1' },
          },
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-01-03'),
          updatedAt: new Date('2025-01-04'),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      ),
      IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
          profileName: 'ESRI CAD Profile',
          dataSourceType: 'esri_service',
          esriConfig: {
            serviceUrl: 'https://services.arcgis.com/data',
            credentials: { token: 'token1' },
          },
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-01-05'),
          updatedAt: new Date('2025-01-06'),
          createdBy: mockUserId,
          updatedBy: mockUserId,
          isDeleted: false,
        },
      ),
    ];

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

    useCase = new ListIntegrationProfiles(deps);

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
    it('should list all integration profiles successfully', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: mockProfiles,
        total: 3,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(3);
      expect(result.total).toBe(3);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(mockRepository.findMany).toHaveBeenCalledWith(expect.any(Object));
    });

    it('should list profiles with pagination', async () => {
      const request: Request = {
        page: 2,
        limit: 2,
      };

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[2]],
        total: 3,
        page: 2,
        limit: 2,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(1);
      expect(result.total).toBe(3);
      expect(result.page).toBe(2);
      expect(result.limit).toBe(2);
      expect(mockRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 2 }));
    });

    it('should filter profiles by type', async () => {
      const request: Request = {
        type: 'cloud_pull',
      };

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: mockProfiles,
        total: 3,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(3);
      expect(mockRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ type: 'cloud_pull' }));
    });

    it('should filter profiles by isActive status', async () => {
      const request: Request = {
        isActive: true,
      };

      const activeProfiles = mockProfiles.filter(p => p.attributes.isActive);

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: activeProfiles,
        total: 2,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.profiles.every(p => p.isActive)).toBe(true);
      expect(mockRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ isActive: true }));
    });

    it('should filter inactive profiles', async () => {
      const request: Request = {
        isActive: false,
      };

      const inactiveProfiles = mockProfiles.filter(p => !p.attributes.isActive);

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: inactiveProfiles,
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.profiles[0].isActive).toBe(false);
    });

    it('should filter profiles by tenantIds', async () => {
      const tenantId1 = new UUID();
      const tenantId2 = new UUID();
      const request: Request = {
        tenantIds: [tenantId1.attributes.value, tenantId2.attributes.value],
      };

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: mockProfiles,
        total: 3,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(3);
      expect(mockRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantIds: expect.arrayContaining([
            expect.objectContaining({ attributes: { value: tenantId1.attributes.value } }),
            expect.objectContaining({ attributes: { value: tenantId2.attributes.value } }),
          ]),
        }),
      );
    });

    it('should return empty list when no profiles exist', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should include all profile fields in response', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[0]],
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      const [profile] = result.profiles;
      expect(profile).toHaveProperty('id');
      expect(profile).toHaveProperty('tenantId');
      expect(profile).toHaveProperty('type');
      expect(profile).toHaveProperty('isActive');
      expect(profile).toHaveProperty('targetEntityType');
      expect(profile).toHaveProperty('profileName');
      expect(profile).toHaveProperty('dataSourceType');
      expect(profile).toHaveProperty('dbConfig');
      expect(profile).toHaveProperty('webServiceConfig');
      expect(profile).toHaveProperty('esriConfig');
      expect(profile).toHaveProperty('fileLocationConfig');
      expect(profile).toHaveProperty('scheduleType');
      expect(profile).toHaveProperty('scheduleConfig');
      expect(profile).toHaveProperty('createdAt');
      expect(profile).toHaveProperty('updatedAt');
    });

    it('should format database config profile correctly', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[0]],
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      const [profile] = result.profiles;
      expect(profile.profileName).toBe('Active CAD Profile');
      expect(profile.dataSourceType).toBe('database');
      expect(profile.dbConfig).toBeDefined();
      expect(profile.dbConfig?.host).toBe('localhost');
      expect(profile.webServiceConfig).toBeNull();
      expect(profile.esriConfig).toBeNull();
    });

    it('should format web service config profile correctly', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[1]],
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      const [profile] = result.profiles;
      expect(profile.profileName).toBe('Inactive Incident Profile');
      expect(profile.dataSourceType).toBe('web_service');
      expect(profile.webServiceConfig).toBeDefined();
      expect(profile.webServiceConfig?.endpointUrl).toBe('https://api.example.com/incidents');
      expect(profile.dbConfig).toBeNull();
      expect(profile.esriConfig).toBeNull();
    });

    it('should format ESRI config profile correctly', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[2]],
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      const [profile] = result.profiles;
      expect(profile.profileName).toBe('ESRI CAD Profile');
      expect(profile.dataSourceType).toBe('esri_service');
      expect(profile.esriConfig).toBeDefined();
      expect(profile.esriConfig?.serviceUrl).toBe('https://services.arcgis.com/data');
      expect(profile.dbConfig).toBeNull();
      expect(profile.webServiceConfig).toBeNull();
    });

    it('should format dates as ISO strings', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: [mockProfiles[0]],
        total: 1,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      const [profile] = result.profiles;
      expect(profile.createdAt).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
      expect(profile.updatedAt).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it('should handle repository errors', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to fetch profiles');
    });

    it('should combine multiple filters', async () => {
      const request: Request = {
        type: 'cloud_pull',
        isActive: true,
        page: 1,
        limit: 5,
      };

      const filteredProfiles = mockProfiles.filter(p => p.attributes.type === 'cloud_pull' && p.attributes.isActive);

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: filteredProfiles,
        total: 2,
        page: 1,
        limit: 5,
      });

      const result = await useCase.handle(mockContext, request);

      expect(result.profiles).toHaveLength(2);
      expect(result.profiles.every(p => p.type === 'cloud_pull')).toBe(true);
      expect(result.profiles.every(p => p.isActive)).toBe(true);
      expect(mockRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'cloud_pull',
          isActive: true,
          page: 1,
          limit: 5,
        }),
      );
    });

    it('should return correct tenant IDs for all profiles', async () => {
      const request: Request = {};

      vi.mocked(mockRepository.findMany).mockResolvedValue({
        data: mockProfiles,
        total: 3,
        page: 1,
        limit: 10,
      });

      const result = await useCase.handle(mockContext, request);

      result.profiles.forEach(profile => {
        expect(profile.tenantId).toBe(mockTenantId.attributes.value);
      });
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.list');
    });
  });
});
