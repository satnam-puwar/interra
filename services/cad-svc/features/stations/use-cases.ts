import { makeCreateStationUseCase, type Deps as CreateStationDeps } from './create-station/create-station.use-case';

import type { Ctx as CreateCtx } from './create-station/create-station.use-case';

// Use the use-case-specific Ctx so the feature-level aggregator matches
// the concrete context expected by the contained use cases.
export type Ctx = CreateCtx;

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
