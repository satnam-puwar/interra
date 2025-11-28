import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import {
  TriggerIntegrationProfileWorkflow,
  type Request,
  type Deps,
} from './trigger-integration-profile-workflow.use-case';
import { IntegrationProfile } from '../../domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';

describe('TriggerIntegrationProfileWorkflow Use Case', () => {
  let mockRepository: IIntegrationProfileRepository;
  let mockAuthService: IAuthorizationService;
  let mockTemporalClient: ITemporalClient;
  let deps: Deps;
  let useCase: TriggerIntegrationProfileWorkflow;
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
        type: 'cloud_pull',
        isActive: true,
        targetEntityType: 'incident',
        shouldBatchEntities: false,
        profileName: 'Test Profile',
        dataSourceType: 'database',
        dbConfig: {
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

    // Set workflow ID for the profile
    mockProfile.setTemporalWorkflowId('workflow-123', mockUserId);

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
      startWorkflow: vi.fn(),
      executeWorkflow: vi.fn(),
    } as unknown as ITemporalClient;

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      temporalClient: mockTemporalClient,
    };

    useCase = new TriggerIntegrationProfileWorkflow(deps);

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
    it('should trigger workflow successfully', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-12345';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.runId).toBe(mockRunId);
      expect(result.workflowId).toMatch(/^workflow-123-\d+$/);
      expect(result.message).toBe('Workflow started successfully');
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), mockTenantId);
      expect(mockTemporalClient.startWorkflow).toHaveBeenCalledWith(
        expect.stringMatching(/^workflow-123-\d+$/),
        'cloudPullWorkflow',
        expect.any(Object),
      );
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should generate unique workflow ID with timestamp', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-67890';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.workflowId).toContain('workflow-123-');
      expect(result.workflowId.split('-').length).toBeGreaterThan(2);
    });

    it('should pass workflow config to Temporal', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-11111';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      await useCase.handle(mockContext, request);

      expect(mockTemporalClient.startWorkflow).toHaveBeenCalledWith(
        expect.any(String),
        'cloudPullWorkflow',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          profileName: 'Test Profile',
          dataSourceType: 'database',
          dataSourceConfig: expect.any(Object),
        }),
      );
    });

    it('should throw NotFoundError if profile does not exist', async () => {
      const request: Request = {
        id: new UUID().attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should throw error if profile is inactive', async () => {
      const inactiveProfile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: false,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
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
      inactiveProfile.setTemporalWorkflowId('workflow-456', mockUserId);

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(inactiveProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'Cannot trigger workflow for inactive profile',
      );
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should throw error if profile has no workflow configured', async () => {
      const profileWithoutWorkflow = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
          dataSourceType: 'database',
          dbConfig: {
            host: 'localhost',
            port: 5432,
            database: 'test_db',
            username: 'user',
            password: 'pass',
            dbType: 'postgresql',
            query: 'SELECT * FROM test',
          },
          temporalWorkflowId: null,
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
        id: profileWithoutWorkflow.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(profileWithoutWorkflow);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Profile does not have a workflow configured');
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should handle Temporal workflow start errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockRejectedValue(new Error('Temporal service unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to start workflow');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository save errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-22222';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockRejectedValue(new Error('Database error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to save profile');
    });

    it('should log workflow trigger information', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-33333';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      await useCase.handle(mockContext, request);

      expect(mockContext.logger.info).toHaveBeenCalledWith(
        'Triggering workflow manually',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          workflowId: expect.stringMatching(/^workflow-123-\d+$/),
        }),
      );
      expect(mockContext.logger.info).toHaveBeenCalledWith(
        'Workflow triggered successfully',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          runId: mockRunId,
        }),
      );
    });

    it('should add event log with correct details', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-44444';

      vi.mocked(mockRepository.findById).mockResolvedValue(mockProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(mockProfile);

      await useCase.handle(mockContext, request);

      expect(mockContext.events.add).toHaveBeenCalledWith(
        'integration-profile.trigger-workflow',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          profileName: 'Test Profile',
          tenantId: mockTenantId.attributes.value,
          triggeredBy: mockUserId.attributes.value,
          workflowId: expect.stringMatching(/^workflow-123-\d+$/),
          runId: mockRunId,
          success: true,
        }),
      );
    });

    it('should trigger workflow for profile with web service config', async () => {
      const webServiceProfile = IntegrationProfile.create(
        {
          tenantId: mockTenantId,
          type: 'cloud_pull',
          isActive: true,
          targetEntityType: 'incident',
          shouldBatchEntities: false,
          profileName: 'Web Service Profile',
          dataSourceType: 'web_service',
          webServiceConfig: {
            endpointUrl: 'https://api.example.com/data',
            serviceType: 'rest',
            authMethod: 'apiKey',
            credentials: {
              apiKey: 'test-key',
            },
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
      webServiceProfile.setTemporalWorkflowId('workflow-web-789', mockUserId);

      const request: Request = {
        id: webServiceProfile.id.attributes.value,
      };

      const mockRunId = 'run-55555';

      vi.mocked(mockRepository.findById).mockResolvedValue(webServiceProfile);
      vi.mocked(mockTemporalClient.startWorkflow).mockResolvedValue(mockRunId);
      vi.mocked(mockRepository.save).mockResolvedValue(webServiceProfile);

      const result = await useCase.handle(mockContext, request);

      expect(result.runId).toBe(mockRunId);
      expect(result.workflowId).toMatch(/^workflow-web-789-\d+$/);
      expect(mockTemporalClient.startWorkflow).toHaveBeenCalled();
    });

    it('should handle repository find errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      vi.mocked(mockRepository.findById).mockRejectedValue(new Error('Database connection error'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to find profile');
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });
  });

  describe('use case key', () => {
    it('should have the correct key', () => {
      expect(useCase.key).toBe('integration-profile.trigger-workflow');
    });
  });
});
