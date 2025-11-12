// Service-level use case aggregator for event-log-svc
import type { Ctx as CommonContext } from '@intterra/event-log';

import {
  runtimeUseCases as eventsRuntimeUseCases,
  type BuiltUseCases as EventsBuiltUseCases,
  type Deps as EventsDeps,
} from './events/use-cases';

import {
  runtimeUseCases as eventTypesRuntimeUseCases,
  type BuiltUseCases as EventTypesBuiltUseCases,
  type Deps as EventTypesDeps,
} from './event-types/use-cases';

// Service-level Context & Deps
export type Ctx = CommonContext;

export type Deps = EventsDeps & EventTypesDeps;

// Types for mediator generics
export type AllUseCases = EventsBuiltUseCases[number] | EventTypesBuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// Runtime array to inject into the Mediator
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [
    ...eventsRuntimeUseCases(deps),
    ...eventTypesRuntimeUseCases(deps),
  ];
}
