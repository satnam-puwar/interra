// Feature-level use case aggregator for health
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  makeCheckHealth,
  type Deps as CheckHealthDeps,
} from './check-health/check-health.use-case';
import {
  makeCheckLiveness,
  type Deps as CheckLivenessDeps,
} from './check-liveness/check-liveness.use-case';
import {
  makeCheckReadiness,
  type Deps as CheckReadinessDeps,
} from './check-readiness/check-readiness.use-case';

// Context and Dependencies
export type Ctx = CommonContext;
export type Deps = CheckHealthDeps & CheckLivenessDeps & CheckReadinessDeps;

// Tuple builder to preserve literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCheckHealth>,
  ReturnType<typeof makeCheckLiveness>,
  ReturnType<typeof makeCheckReadiness>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCheckHealth(deps),
    makeCheckLiveness(deps),
    makeCheckReadiness(deps),
  ] as const;
}

// Types for mediator generics
export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// Runtime array to inject into the Mediator
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
