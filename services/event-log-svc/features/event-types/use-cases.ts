// Feature-level use case aggregator for event-types
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  makeGetEventTypes,
  type Deps as GetEventTypesDeps,
} from './get-event-types/get-event-types.use-case';

// Context and Dependencies
export type Ctx = CommonContext;
export type Deps = GetEventTypesDeps;

// Tuple builder to preserve literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeGetEventTypes>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeGetEventTypes(deps),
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
