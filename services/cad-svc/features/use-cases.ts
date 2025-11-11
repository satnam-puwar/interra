// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';

import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';
import {
  runtimeUseCases as stationRuntimeUseCases,
  type BuiltUseCases as StationBuiltUseCases,
  type Deps as StationDeps,
} from './stations/use-cases';

// ---- Service-level Context & Deps -------------------------------------------
// If you add more factories with their own ctx/deps, intersect them here.
export type Ctx = CommonContext;

export type Deps = HealthDeps & StationDeps;

// ---- Types for mediator generics --------------------------------------------
export type AllUseCases = HealthBuiltUseCases[number] | StationBuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// ---- Runtime array to inject into the Mediator ------------------------------
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...healthRuntimeUseCases(deps), ...stationRuntimeUseCases(deps)];
}
