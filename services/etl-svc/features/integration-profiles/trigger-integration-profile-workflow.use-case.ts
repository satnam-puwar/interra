import { Effect, pipe } from 'effect';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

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
  temporalClient: TemporalClientService;
};

/**
 * Helper: Find profile by ID
 */
const findProfileEffect = (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
) =>
  Effect.tryPromise({
    try: () => repository.findById(profileId, tenantId),
    catch: (error) => new Error(`Failed to find profile: ${error}`),
  });

/**
 * Helper: Validate profile exists and is active
 */
const validateProfile = (profile: any) =>
  pipe(
    Effect.sync(() => profile),
    Effect.flatMap((p) =>
      p ? Effect.succeed(p) : Effect.fail(new NotFoundError('Integration profile not found')),
    ),
    Effect.flatMap((p) =>
      p.attributes.isActive
        ? Effect.succeed(p)
        : Effect.fail(new Error('Cannot trigger workflow for inactive profile')),
    ),
    Effect.flatMap((p) =>
      p.attributes.temporalWorkflowId
        ? Effect.succeed(p)
        : Effect.fail(new Error('Profile does not have a workflow configured')),
    ),
  );

/**
 * Helper: Start workflow
 */
const startWorkflowEffect = (
  temporalClient: TemporalClientService,
  workflowId: string,
  workflowInput: any,
) =>
  Effect.tryPromise({
    try: () => temporalClient.startWorkflow(workflowId, 'cloudPullWorkflow', workflowInput),
    catch: (error) => new Error(`Failed to start workflow: ${error}`),
  });

/**
 * Helper: Save profile
 */
const saveProfileEffect = (repository: IIntegrationProfileRepository, profile: any) =>
  Effect.tryPromise({
    try: () => repository.save(profile),
    catch: (error) => new Error(`Failed to save profile: ${error}`),
  });

export class TriggerIntegrationProfileWorkflow
  implements KeyedUseCase<Ctx, typeof key, Request, Response>
{
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:trigger', resource);

    const program = pipe(
      findProfileEffect(integrationProfileRepository, new UUID(request.id), resolvedTenantId),
      Effect.flatMap(validateProfile),
      Effect.flatMap((profile) => {
        const timestamp = Date.now();
        const workflowId = `${profile.attributes.temporalWorkflowId}-${timestamp}`;
        const workflowInput = profile.getWorkflowConfig();

        logger.info('Triggering workflow manually', {
          profileId: profile.id.attributes.value,
          workflowId,
        });

        return pipe(
          startWorkflowEffect(temporalClient, workflowId, workflowInput),
          Effect.flatMap((runId) =>
            pipe(
              saveProfileEffect(integrationProfileRepository, profile),
              Effect.map(() => {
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
              }),
            ),
          ),
        );
      }),
    );

    return Effect.runPromise(program);
  };
}

export const makeTriggerIntegrationProfileWorkflow = (
  deps: Deps,
): TriggerIntegrationProfileWorkflow => new TriggerIntegrationProfileWorkflow(deps);
