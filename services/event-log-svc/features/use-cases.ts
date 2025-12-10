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

import {
  runtimeUseCases as retentionPoliciesRuntimeUseCases,
  type BuiltUseCases as RetentionPoliciesBuiltUseCases,
  type Deps as RetentionPoliciesDeps,
} from './retention-policies/use-cases';

import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

import {
  runtimeUseCases as piiManagementRuntimeUseCases,
  type BuiltUseCases as PIIManagementBuiltUseCases,
  type Deps as PIIManagementDeps,
} from './pii-management/use-cases';

import {
  runtimeUseCases as piiAccessRuntimeUseCases,
  type BuiltUseCases as PIIAccessBuiltUseCases,
  type Deps as PIIAccessDeps,
} from './pii-access/use-cases';

// Service-level Context & Deps
export type Ctx = CommonContext;

export type Deps = EventsDeps & EventTypesDeps & RetentionPoliciesDeps & HealthDeps & PIIManagementDeps & PIIAccessDeps;

// Types for mediator generics
export type AllUseCases =
  | EventsBuiltUseCases[number]
  | EventTypesBuiltUseCases[number]
  | RetentionPoliciesBuiltUseCases[number]
  | HealthBuiltUseCases[number]
  | PIIManagementBuiltUseCases[number]
  | PIIAccessBuiltUseCases[number];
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
    ...retentionPoliciesRuntimeUseCases(deps),
    ...healthRuntimeUseCases(deps),
    ...piiManagementRuntimeUseCases(deps),
    ...piiAccessRuntimeUseCases(deps),
  ];
}
