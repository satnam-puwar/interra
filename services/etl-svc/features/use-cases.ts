/**
 * Use Cases Registry
 * 
 * This file registers all use cases for the ETL service.
 * Currently only includes health check use cases.
 * Additional use cases will be added in PR #3.
 * 
 * Planned use case groups for PR #3:
 * - Integration Profile management
 * - ETL workflow triggers
 * - ODS entity management
 * - Field mapping configuration
 * - Transformation rules
 * 
 * Use cases follow the mediator pattern for:
 * - Consistent request/response handling
 * - Centralized middleware (logging, timing, authorization)
 * - Event publishing
 * - Transaction management
 */

import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

export type Ctx = CommonContext;
export type Deps = HealthDeps; // Will be extended in PR #2 with repository dependencies

export type RuntimeUseCases = HealthBuiltUseCases[number];

type AllUseCases = RuntimeUseCases;

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...healthRuntimeUseCases(deps)];
}
