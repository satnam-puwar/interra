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

export class DeleteIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:delete', resource);

    const profile = await integrationProfileRepository.findById(
      new UUID(request.id),
      resolvedTenantId,
    );

    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    let temporalScheduleDeleted = false;

    // Delete Temporal schedule if it exists
    if (profile.attributes.temporalScheduleId) {
      try {
        await temporalClient.deleteSchedule(profile.attributes.temporalScheduleId);
        temporalScheduleDeleted = true;
        logger.info('Deleted Temporal schedule', {
          scheduleId: profile.attributes.temporalScheduleId,
          profileId: request.id,
        });
      } catch (error) {
        logger.error('Failed to delete Temporal schedule', {
          error,
          scheduleId: profile.attributes.temporalScheduleId,
          profileId: request.id,
        });
        // Continue with deletion even if Temporal schedule deletion fails
      }
    }

    // Delete the profile
    await integrationProfileRepository.delete(new UUID(request.id), resolvedTenantId, principal.userId);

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

    return {
      success: true,
    };
  };
}