import type { Ctx } from '@intterra/event-log';
import {
  makeListWarehouseIncidents,
  type Deps as ListIncidentsDeps,
} from './list-incidents/list-incidents.use-case';
import {
  makeMarkIncidentsSynced,
  type Deps as MarkIncidentsSyncedDeps,
} from './mark-incidents-synced/mark-incidents-synced.use-case';

export type { Ctx };
export type Deps = ListIncidentsDeps & MarkIncidentsSyncedDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeListWarehouseIncidents>,
  ReturnType<typeof makeMarkIncidentsSynced>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeListWarehouseIncidents(deps), makeMarkIncidentsSynced(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
