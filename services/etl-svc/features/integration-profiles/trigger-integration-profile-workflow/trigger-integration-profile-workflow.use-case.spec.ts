import { describe, it, expect, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Ctx } from '@intterra/event-log';
import type { IAuthorizationService } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import {
  TriggerIntegrationProfileWorkflow,
  type Request,
  type Deps,
} from './trigger-integration-profile-workflow.use-case';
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

describe('TriggerIntegrationProfileWorkflow Use Case', () => {
  let mockRepository: MockedObject<IIntegrationProfileRepository>;
  let mockAuthService: MockedObject<IAuthorizationService>;
  let mockTemporalClient: MockedObject<ITemporalClient>;
  let deps: Deps;
  let useCase: TriggerIntegrationProfileWorkflow;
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

    // Set workflow ID for the profile
    mockProfile.setWorkflowId('workflow-123', user1Id);

    mockRepository = createMockIntegrationProfileRepository();
    mockAuthService = createMockAuthorizationService();
    mockTemporalClient = createMockTemporalClient();

    deps = {
      integrationProfileRepository: mockRepository,
      authorizationService: mockAuthService,
      temporalClient: mockTemporalClient,
    };

    useCase = new TriggerIntegrationProfileWorkflow(deps);

    mockContext = buildMockedContextWithSpies();
  });

  describe('handle', () => {
    it('should trigger workflow successfully without unnecessary save', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-12345';

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

      const result = await useCase.handle(mockContext, request);

      expect(result.runId).toBe(mockRunId);
      expect(result.workflowId).toMatch(/^workflow-123-\d+$/);
      expect(result.message).toBe('Workflow started successfully');
      expect(mockRepository.findById).toHaveBeenCalledWith(expect.any(UUID), tenant1Id);
      expect(mockTemporalClient.startWorkflow).toHaveBeenCalledWith(
        expect.stringMatching(/^workflow-123-\d+$/),
        'cloudPullWorkflow',
        expect.any(Object),
      );
      // Note: save should NOT be called since profile is not mutated
      expect(mockRepository.save).not.toHaveBeenCalled();
      expect(mockContext.events.add).toHaveBeenCalled();
    });

    it('should generate unique workflow ID with timestamp', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-67890';

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

      const result = await useCase.handle(mockContext, request);

      expect(result.workflowId).toContain('workflow-123-');
      expect(result.workflowId.split('-').length).toBeGreaterThan(2);
    });

    it('should pass workflow config to Temporal', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-11111';

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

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

      mockRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Integration profile not found');
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should throw error if profile is inactive', async () => {
      const inactiveProfile = IntegrationProfile.create(
        buildNoDataSourceProfileAttributes(tenant1Id, { isActive: false }),
        buildEntityMetadata(user1Id),
      );
      inactiveProfile.setWorkflowId('workflow-456', user1Id);

      const request: Request = {
        id: inactiveProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(inactiveProfile);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow(
        'Cannot trigger workflow for inactive profile',
      );
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should throw error if profile has no workflow configured', async () => {
      const profileWithoutWorkflow = IntegrationProfile.create(
        buildDatabaseProfileAttributes(tenant1Id, { isActive: true }),
        buildEntityMetadata(user1Id),
      );

      const request: Request = {
        id: profileWithoutWorkflow.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(profileWithoutWorkflow);

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Profile does not have a workflow configured');
      expect(mockTemporalClient.startWorkflow).not.toHaveBeenCalled();
    });

    it('should handle Temporal workflow start errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockRejectedValue(new Error('Temporal service unavailable'));

      await expect(useCase.handle(mockContext, request)).rejects.toThrow('Failed to start workflow');
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should log workflow trigger information', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      const mockRunId = 'run-33333';

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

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

      mockRepository.findById.mockResolvedValue(mockProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

      await useCase.handle(mockContext, request);

      expect(mockContext.events.add).toHaveBeenCalledWith(
        'integration-profile.trigger-workflow',
        expect.objectContaining({
          profileId: mockProfile.id.attributes.value,
          profileName: 'Test Profile',
          tenantId: tenant1Id.attributes.value,
          triggeredBy: user1Id.attributes.value,
          workflowId: expect.stringMatching(/^workflow-123-\d+$/),
          runId: mockRunId,
          success: true,
        }),
      );
    });

    it('should trigger workflow for profile with web service config', async () => {
      const webServiceProfile = IntegrationProfile.create(
        buildWebServiceProfileAttributes(tenant1Id, {
          isActive: true,
          profileName: 'Web Service Profile',
        }),
        buildEntityMetadata(user1Id),
      );
      webServiceProfile.setWorkflowId('workflow-web-789', user1Id);

      const request: Request = {
        id: webServiceProfile.id.attributes.value,
      };

      const mockRunId = 'run-55555';

      mockRepository.findById.mockResolvedValue(webServiceProfile);
      mockTemporalClient.startWorkflow.mockResolvedValue(mockRunId);

      const result = await useCase.handle(mockContext, request);

      expect(result.runId).toBe(mockRunId);
      expect(result.workflowId).toMatch(/^workflow-web-789-\d+$/);
      expect(mockTemporalClient.startWorkflow).toHaveBeenCalled();
    });

    it('should handle repository find errors', async () => {
      const request: Request = {
        id: mockProfile.id.attributes.value,
      };

      mockRepository.findById.mockRejectedValue(new Error('Database connection error'));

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
