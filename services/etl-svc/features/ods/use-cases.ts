import type { Ctx } from '@intterra/event-log';
import {
  makeListODSEntities,
  type Deps as ListODSEntitiesDeps,
} from './list-entities/list-entities.use-case';
import {
  makeMarkEntitiesSynced,
  type Deps as MarkEntitiesSyncedDeps,
} from './mark-entities-synced/mark-entities-synced.use-case';

export type { Ctx };
export type Deps = ListODSEntitiesDeps & MarkEntitiesSyncedDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeListODSEntities>,
  ReturnType<typeof makeMarkEntitiesSynced>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeListODSEntities(deps), makeMarkEntitiesSynced(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
