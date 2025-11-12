// Feature-level use case aggregator for event-types
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  makeCreateEventType,
  type Deps as CreateEventTypeDeps,
} from './create-event-type/create-event-type.use-case';
import {
  makeDeactivateEventType,
  type Deps as DeactivateEventTypeDeps,
} from './deactivate-event-type/deactivate-event-type.use-case';
import {
  makeGetEventTypes,
  type Deps as GetEventTypesDeps,
} from './get-event-types/get-event-types.use-case';
import {
  makeUpdateEventType,
  type Deps as UpdateEventTypeDeps,
} from './update-event-type/update-event-type.use-case';

// Context and Dependencies
export type Ctx = CommonContext;
export type Deps = CreateEventTypeDeps & DeactivateEventTypeDeps & GetEventTypesDeps & UpdateEventTypeDeps;

// Tuple builder to preserve literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateEventType>,
  ReturnType<typeof makeDeactivateEventType>,
  ReturnType<typeof makeGetEventTypes>,
  ReturnType<typeof makeUpdateEventType>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateEventType(deps),
    makeDeactivateEventType(deps),
    makeGetEventTypes(deps),
    makeUpdateEventType(deps),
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
