// Feature-level use case aggregator for events
import type { Ctx as CommonContext } from '@intterra/event-log';
import { makeGetAggregate, type Deps as GetAggregateDeps } from './get-aggregate/get-aggregate.use-case';
import { makeGetEvent, type Deps as GetEventDeps } from './get-event/get-event.use-case';
import { makeSearchEvents, type Deps as SearchEventsDeps } from './search-events/search-events.use-case';
import { makeCreateEvent, type Deps as CreateEventLogDeps } from './create-event/create-event.use-case';

// Context and Dependencies
export type Ctx = CommonContext;
export type Deps = GetAggregateDeps & GetEventDeps & SearchEventsDeps & CreateEventLogDeps;
// Tuple builder to preserve literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeGetAggregate>,
  ReturnType<typeof makeGetEvent>,
  ReturnType<typeof makeSearchEvents>,
  ReturnType<typeof makeCreateEvent>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeGetAggregate(deps), makeGetEvent(deps), makeSearchEvents(deps), makeCreateEvent(deps)] as const;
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
