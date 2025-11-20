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
const findProfile = async (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
) => {
  try {
    return await repository.findById(profileId, tenantId);
  } catch (error) {
    throw new Error(`Failed to find profile: ${error}`);
  }
};

/**
 * Helper: Validate profile exists
 */
const validateProfileExists = (profile: any) => {
  if (!profile) {
    throw new NotFoundError('Integration profile not found');
  }
  return profile;
};

/**
 * Helper: Delete Temporal schedule if exists
 */
const deleteTemporalSchedule = async (
  temporalClient: TemporalClientService,
  scheduleId: string | null,
  logger: any,
) => {
  if (!scheduleId) return false;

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
 * Helper: Delete profile from repository
 */
const deleteProfile = async (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
  userId: UUID,
) => {
  try {
    await repository.delete(profileId, tenantId, userId);
  } catch (error) {
    throw new Error(`Failed to delete profile: ${error}`);
  }
};

export class DeleteIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:delete', resource);

    const foundProfile = await findProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId);
    const profile = validateProfileExists(foundProfile);

    const temporalScheduleDeleted = await deleteTemporalSchedule(
      temporalClient,
      profile.attributes.temporalScheduleId ?? null,
      logger,
    );

    await deleteProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId, principal.userId);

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