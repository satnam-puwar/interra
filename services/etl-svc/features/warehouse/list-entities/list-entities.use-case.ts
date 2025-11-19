import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IWarehouseRepository } from '@domain/repositories/warehouse.repo.interface';
import type { WarehouseEntityType } from '@domain/entities/warehouse-entity.entity';

export const key = 'warehouse.entities.list' as const;

export type Request = {
  tenantId: UUID;
  entityType?: WarehouseEntityType | undefined;
  externalSource?: string | undefined;
  synced?: boolean | undefined;
  since?: Date | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};

export type Response = {
  entities: Array<{
    id: string;
    tenantId: string;
    integrationId: string;
    entityType: string;
    externalId: string;
    externalSource: string;
    entityData: Record<string, unknown>;
    syncedToTargetSvc: boolean;
    syncedAt: string | null;
    createdAt: string;
  }>;
  total: number;
  limit: number;
  offset: number;
};

export type Deps = {
  warehouseRepository: IWarehouseRepository;
};

export class ListWarehouseEntities implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (_ctx, request) => {
    const { warehouseRepository } = this.deps;

    const result = await warehouseRepository.findMany(
      {
        entityType: request.entityType,
        externalSource: request.externalSource,
        synced: request.synced,
        since: request.since,
        limit: request.limit ?? 100,
        offset: request.offset ?? 0,
      },
      request.tenantId,
    );

    return {
      entities: result.entities.map((entity) => ({
        id: entity.id.attributes.value,
        tenantId: entity.attributes.tenantId.attributes.value,
        integrationId: entity.attributes.integrationId.attributes.value,
        entityType: entity.attributes.entityType,
        externalId: entity.attributes.externalId,
        externalSource: entity.attributes.externalSource,
        entityData: entity.attributes.entityData,
        syncedToTargetSvc: entity.attributes.syncedToTargetSvc,
        syncedAt: entity.attributes.syncedAt?.toISOString() ?? null,
        createdAt: entity.createdAt.toISOString(),
      })),
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    };
  };
}

export const makeListWarehouseEntities = (deps: Deps): ListWarehouseEntities =>
  new ListWarehouseEntities(deps);
