import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IIncidentWarehouseRepository } from '@domain/repositories/incident-warehouse.repo.interface';

export const key = 'warehouse.incidents.markSynced' as const;

export type Request = {
  incidentIds: string[];
  tenantId: UUID;
};

export type Response = {
  markedCount: number;
};

export type Deps = {
  incidentWarehouseRepository: IIncidentWarehouseRepository;
};

export class MarkIncidentsSynced implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal } = ctx;
    const { incidentWarehouseRepository } = this.deps;

    const ids = request.incidentIds.map((id) => new UUID(id));
    const markedCount = await incidentWarehouseRepository.markAsSynced(ids, request.tenantId, principal.userId);

    return {
      markedCount,
    };
  };
}

export const makeMarkIncidentsSynced = (deps: Deps): MarkIncidentsSynced => new MarkIncidentsSynced(deps);
