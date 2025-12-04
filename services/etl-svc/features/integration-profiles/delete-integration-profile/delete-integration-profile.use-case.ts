import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';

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
 * Helper: Validate profile exists
 */
const validateProfileExists = (profile: IntegrationProfile | null): IntegrationProfile => {
  if (profile === null) {
    throw new NotFoundError('Integration profile not found');
  }
  return profile;
};

/**
 * Helper: Delete Temporal schedule if exists
 */
const deleteTemporalSchedule = async (
  temporalClient: ITemporalClient,
  scheduleId: string | null,
  logger: {
    info: (msg: string, meta: Record<string, unknown>) => void;
    error: (msg: string, meta: Record<string, unknown>) => void;
  },
): Promise<boolean> => {
  if (scheduleId === null || scheduleId === '') return false;

  try {
    await temporalClient.deleteSchedule(scheduleId);
    logger.info('Deleted Temporal schedule', { scheduleId });
    return true;
  } catch (error: unknown) {
    logger.error('Failed to delete Temporal schedule', { error, scheduleId });
    return false;
  }
};

/**
 * Helper: Soft delete profile from repository
 */
const deleteProfile = async (
  repository: IIntegrationProfileRepository,
  profile: IntegrationProfile,
  userId: UUID,
): Promise<void> => {
  try {
    profile.delete(userId);
    await repository.save(profile);
  } catch (error) {
    throw new Error(`Failed to delete profile: ${String(error)}`);
  }
};

export class DeleteIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { authorizationService, integrationProfileRepository, temporalClient } = this.deps;
    const resource: Resource = {
      kind: 'integration-profile',
      id: request.id,
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id}`,
    };

    await authorizationService.enforceOrThrow(principal, 'delete', resource, 'fine');

    const foundProfile = await findProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId);
    const profile = validateProfileExists(foundProfile);

    const temporalScheduleDeleted = await deleteTemporalSchedule(
      temporalClient,
      profile.attributes.scheduleId ?? null,
      logger,
    );

    await deleteProfile(integrationProfileRepository, profile, principal.userId);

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
  };
}
