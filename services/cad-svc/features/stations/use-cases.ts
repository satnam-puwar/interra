import type { Ctx as CommonContext } from '@intterra/event-log';

import { makeCreateStationUseCase, type Deps as CreateStationDeps } from './create-station/create-station.use-case';

export type Ctx = CommonContext;

export type Deps = CreateStationDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------

export type BuiltUseCases = readonly [ReturnType<typeof makeCreateStationUseCase>];

export function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeCreateStationUseCase(deps)] as const;
}

// ---- Types for mediator generics --------------------------------------------

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// ---- Runtime array to inject into the Mediator ------------------------------

export function runtimeUseCases(deps: Deps): ReadonlyArray<BuiltUseCases[number]> {
  return buildUseCases(deps);
}
