import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { IJobScheduler } from '@domain/ports/job-scheduler.port';

export const key = 'integration-profile.delete' as const;

export type Request = {
  id: UUID;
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
  scheduleDeleted: boolean;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  jobScheduler: IJobScheduler;
};

export class DeleteIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, events } = ctx;
    const { authorizationService, integrationProfileRepository, jobScheduler } = this.deps;

    const resource: Resource = {
      kind: 'integration-profile',
      id: request.id.attributes.value,
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id.attributes.value}`,
    };

    await authorizationService.enforceOrThrow(principal, 'delete', resource, 'fine');

    const profile = await integrationProfileRepository.findById(request.id, resolvedTenantId);

    if (!profile) {
      throw new NotFoundError(`IntegrationProfile with id ${request.id.attributes.value} not found`);
    }

    // Delete schedule if exists
    let scheduleDeleted = false;
    const { scheduleId } = profile.attributes;
    if (typeof scheduleId === 'string' && scheduleId.length > 0) {
      await jobScheduler.deleteSchedule(scheduleId);
      scheduleDeleted = true;
    }

    // Soft delete the profile
    profile.delete(principal.userId);
    await integrationProfileRepository.save(profile);

    // Publish event
    const eventDetails: EventLogDetails = {
      profileId: profile.id.attributes.value,
      profileName: profile.attributes.profileName ?? null,
      profileType: profile.attributes.type,
      tenantId: resolvedTenantId.attributes.value,
      deletedBy: principal.userId.attributes.value,
      deletedAt: new Date().toISOString(),
      scheduleDeleted,
    };
    events.add(key, eventDetails);

    return { success: true };
  };
}

export const makeDeleteIntegrationProfileUseCase = (deps: Deps): DeleteIntegrationProfile => {
  return new DeleteIntegrationProfile(deps);
};
