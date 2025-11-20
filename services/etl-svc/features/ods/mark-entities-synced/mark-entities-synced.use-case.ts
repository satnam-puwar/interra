import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';

export const key = 'ods.entities.markSynced' as const;

export type Request = {
  entityIds: string[];
};

export type Response = {
  success: boolean;
  markedCount: number;
  events?: Array<{
    eventType: string;
    entityId: string;
    aggregateType: string;
    payload: Record<string, unknown>;
  }>;
};

export type Deps = {
  odsRepository: IODSRepository;
};

export class MarkEntitiesSynced implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { odsRepository } = this.deps;

    const ids = request.entityIds.map((id) => new UUID(id));

    const markedCount = await odsRepository.markAsSynced(
      ids,
      ctx.resolvedTenantId,
      ctx.principal.userId
    );

    // Publish event log for each synced entity
    const events = ids.map((entityId) => ({
      eventType: 'ODSEntitySynced',
      entityId: entityId.attributes.value,
      aggregateType: 'ODSEntity',
      payload: {
        entityId: entityId.attributes.value,
        tenantId: ctx.resolvedTenantId.attributes.value,
        syncedBy: ctx.principal.userId.attributes.value,
        syncedAt: new Date().toISOString(),
      },
    }));

    return { 
      success: true, 
      markedCount,
      events 
    };
  };
}

export const makeMarkEntitiesSynced = (deps: Deps): MarkEntitiesSynced => new MarkEntitiesSynced(deps);
