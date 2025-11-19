import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IWarehouseRepository } from '@domain/repositories/warehouse.repo.interface';

export const key = 'warehouse.entities.markSynced' as const;

export type Request = {
  entityIds: string[];
};

export type Response = {
  success: boolean;
  markedCount: number;
};

export type Deps = {
  warehouseRepository: IWarehouseRepository;
};

export class MarkEntitiesSynced implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { warehouseRepository } = this.deps;

    const ids = request.entityIds.map((id) => new UUID(id));

    const markedCount = await warehouseRepository.markAsSynced(
      ids,
      ctx.resolvedTenantId,
      ctx.principal.userId
    );

    return { success: true, markedCount };
  };
}

export const makeMarkEntitiesSynced = (deps: Deps): MarkEntitiesSynced => new MarkEntitiesSynced(deps);
