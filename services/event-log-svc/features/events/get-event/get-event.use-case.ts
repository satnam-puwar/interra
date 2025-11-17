import type { EventLog } from '@domain/entities/event-log.entity';
import type { IPIIHandler } from '@domain/interfaces/pii-handler.interface';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event.get' as const;

export type Request = {
  id: UUID;
  piiLevel?: 'masked' | 'partial' | 'decrypted';
};

export type Response = {
  event: EventLog;
};

export type Deps = {
  eventLogRepository: IEventLogRepository;
  authorizationService: IAuthorizationService;
  piiHandler: IPIIHandler;
};

export class GetEvent implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventLogRepository, authorizationService, piiHandler } = this.deps;

    // Enforce fine-grained authorization for specific event
    await GetEvent.enforceEventRead(principal, request.id, resolvedTenantId, authorizationService);

    // Fetch from repository
    const event = await eventLogRepository.findById(request.id, resolvedTenantId);

    if (!event) {
      throw new NotFoundError(`Event with ID ${request.id.attributes.value} not found`);
    }

    // Apply PII handling
    const piiLevel = request.piiLevel ?? 'masked';
    const processedEvent = piiHandler.applyPIIHandling(event, piiLevel);

    return { event: processedEvent };
  };

  /**
   * Private static method for enforcing event read authorization
   */
  private static async enforceEventRead(
    principal: Principal,
    eventId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-log',
      id: eventId.attributes.value,
      uri: `tenant/${tenantId.attributes.value}/event/${eventId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

// Factory function
export const makeGetEvent = (deps: Deps): GetEvent => new GetEvent(deps);
