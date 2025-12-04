import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';

export const key = 'integration-profile.trigger-workflow' as const;

export type Request = {
  id: string;
};

export type Response = {
  workflowId: string;
  runId: string;
  message: string;
};

type EventLogDetails = {
  profileId: string;
  profileName: string | null;
  tenantId: string;
  triggeredBy: string;
  triggeredAt: string;
  workflowId: string;
  runId: string;
  success: boolean;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  temporalClient: ITemporalClient;
};

/**
 * Helper: Find profile by ID
 */
const findProfile = async (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
): Promise<IntegrationProfile | null> => {
  try {
    return await repository.findById(profileId, tenantId);
  } catch (error) {
    throw new Error(`Failed to find profile: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * Helper: Validate profile exists and is active
 */
const validateProfile = (profile: IntegrationProfile | null): IntegrationProfile => {
  if (profile === null) {
    throw new NotFoundError('Integration profile not found');
  }
  if (profile.attributes.isActive === false) {
    throw new Error('Cannot trigger workflow for inactive profile');
  }
  if (
    profile.attributes.workflowId === null ||
    profile.attributes.workflowId === undefined ||
    profile.attributes.workflowId === ''
  ) {
    throw new Error('Profile does not have a workflow configured');
  }

  // Validate that data source configuration is set
  if (profile.attributes.dataSourceType === null || profile.attributes.dataSourceType === undefined) {
    throw new Error('Profile does not have a data source type configured');
  }

  // Check that the appropriate config is set for the data source type
  const { dataSourceType, dataSourceConfig } = profile.attributes;
  let configMissing = false;
  let configFieldName = '';

  switch (dataSourceType) {
    case 'database':
      configMissing = dataSourceConfig === null || dataSourceConfig === undefined;
      configFieldName = 'dbConfig';
      break;
    case 'web_service':
      configMissing = dataSourceConfig === null || dataSourceConfig === undefined;
      configFieldName = 'webServiceConfig';
      break;
    case 'esri_service':
      configMissing = dataSourceConfig === null || dataSourceConfig === undefined;
      configFieldName = 'esriConfig';
      break;
    case 'file_location':
      configMissing = dataSourceConfig === null || dataSourceConfig === undefined;
      configFieldName = 'fileLocationConfig';
      break;
  }

  if (configMissing) {
    throw new Error(
      `Profile data source is set to '${dataSourceType}' but ${configFieldName} is not configured. Please update the profile with the required configuration.`,
    );
  }

  return profile;
};

/**
 * Helper: Start workflow
 */
const startWorkflow = async (
  temporalClient: ITemporalClient,
  workflowId: string,
  workflowInput: Record<string, unknown>,
): Promise<string> => {
  try {
    return await temporalClient.startWorkflow(workflowId, 'cloudPullWorkflow', workflowInput);
  } catch (error) {
    throw new Error(`Failed to start workflow: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * Helper: Save profile
 */
const saveProfile = async (
  repository: IIntegrationProfileRepository,
  profile: IntegrationProfile,
): Promise<IntegrationProfile> => {
  try {
    return await repository.save(profile);
  } catch (error) {
    throw new Error(`Failed to save profile: ${error instanceof Error ? error.message : String(error)}`);
  }
};

export class TriggerIntegrationProfileWorkflow implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:trigger', resource);

    const foundProfile = await findProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId);
    const profile = validateProfile(foundProfile);

    const timestamp = Date.now();
    const workflowId = `${profile.attributes.workflowId}-${timestamp}`;
    const workflowInput = profile.getWorkflowConfig();

    logger.info('Triggering workflow manually', {
      profileId: profile.id.attributes.value,
      workflowId,
    });

    const runId = await startWorkflow(temporalClient, workflowId, workflowInput);
    await saveProfile(integrationProfileRepository, profile);

    logger.info('Workflow triggered successfully', {
      profileId: profile.id.attributes.value,
      workflowId,
      runId,
    });

    // Publish event log
    const eventDetails: EventLogDetails = {
      profileId: profile.id.attributes.value,
      profileName: profile.attributes.profileName ?? null,
      tenantId: resolvedTenantId.attributes.value,
      triggeredBy: principal.userId.attributes.value,
      triggeredAt: new Date().toISOString(),
      workflowId,
      runId,
      success: true,
    };
    events.add(key, eventDetails);

    return {
      workflowId,
      runId,
      message: 'Workflow started successfully',
    };
  };
}

export const makeTriggerIntegrationProfileWorkflow = (deps: Deps): TriggerIntegrationProfileWorkflow =>
  new TriggerIntegrationProfileWorkflow(deps);
