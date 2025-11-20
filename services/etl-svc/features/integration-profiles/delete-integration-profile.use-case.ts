import { Effect, pipe } from 'effect';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.delete' as const;

export type Request = {
  id: string;
};

export type Response = {
  success: boolean;
};

type EventLogDetails = {
  profileId: string;
  profileName: string | null;
  profileType: string;
  tenantId: string;
  deletedBy: string;
  deletedAt: string;
  temporalScheduleDeleted: boolean;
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
 * Helper: Validate profile exists
 */
const validateProfileExists = (profile: any) =>
  profile
    ? Effect.succeed(profile)
    : Effect.fail(new NotFoundError('Integration profile not found'));

/**
 * Helper: Delete Temporal schedule if exists
 */
const deleteTemporalScheduleEffect = (
  temporalClient: TemporalClientService,
  scheduleId: string | null,
  logger: any,
) =>
  scheduleId
    ? pipe(
        Effect.tryPromise({
          try: async () => {
            await temporalClient.deleteSchedule(scheduleId);
            logger.info('Deleted Temporal schedule', { scheduleId });
            return true;
          },
          catch: (error: unknown) => {
            logger.error('Failed to delete Temporal schedule', { error, scheduleId });
            return false;
          },
        }),
        Effect.catchAll(() => Effect.succeed(false)),
      )
    : Effect.succeed(false);

/**
 * Helper: Delete profile from repository
 */
const deleteProfileEffect = (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
  userId: UUID,
) =>
  Effect.tryPromise({
    try: () => repository.delete(profileId, tenantId, userId),
    catch: (error) => new Error(`Failed to delete profile: ${error}`),
  });

export class DeleteIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:delete', resource);

    const program = pipe(
      findProfileEffect(integrationProfileRepository, new UUID(request.id), resolvedTenantId),
      Effect.flatMap(validateProfileExists),
      Effect.flatMap((profile) =>
        pipe(
          deleteTemporalScheduleEffect(temporalClient, profile.attributes.temporalScheduleId, logger),
          Effect.flatMap((temporalScheduleDeleted) =>
            pipe(
              deleteProfileEffect(integrationProfileRepository, new UUID(request.id), resolvedTenantId, principal.userId),
              Effect.map(() => {
                // Publish event log
                const eventDetails: EventLogDetails = {
                  profileId: profile.id.attributes.value,
                  profileName: profile.attributes.profileName ?? null,
                  profileType: profile.attributes.type,
                  tenantId: resolvedTenantId.attributes.value,
                  deletedBy: principal.userId.attributes.value,
                  deletedAt: new Date().toISOString(),
                  temporalScheduleDeleted,
                };
                events.add(key, eventDetails);

                return { success: true };
              }),
            ),
          ),
        ),
      ),
    );

    return Effect.runPromise(program);
  };
}