import type { Ctx as CommonContext } from '@intterra/event-log';
import { makeGetReadyUseCase, type Deps as GetReadyDeps } from './get-ready/get-ready.use-case';

export type Ctx = CommonContext;
export type Deps = GetReadyDeps;

export type BuiltUseCases = readonly [ReturnType<typeof makeGetReadyUseCase>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeGetReadyUseCase(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
