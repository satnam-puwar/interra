import type { Ctx } from '@intterra/event-log';
import {
  makeListODSEntities,
  type Deps as ListODSEntitiesDeps,
} from './list-entities/list-entities.use-case';

export type { Ctx };
export type Deps = ListODSEntitiesDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeListODSEntities>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeListODSEntities(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
