import type { Ctx } from '@intterra/event-log';
import {
  makeListWarehouseEntities,
  type Deps as ListWarehouseEntitiesDeps,
} from './list-entities/list-entities.use-case';
import {
  makeMarkEntitiesSynced,
  type Deps as MarkEntitiesSyncedDeps,
} from './mark-entities-synced/mark-entities-synced.use-case';

export type { Ctx };
export type Deps = ListWarehouseEntitiesDeps & MarkEntitiesSyncedDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeListWarehouseEntities>,
  ReturnType<typeof makeMarkEntitiesSynced>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeListWarehouseEntities(deps), makeMarkEntitiesSynced(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
