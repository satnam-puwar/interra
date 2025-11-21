import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

export type Ctx = CommonContext;
export type Deps = HealthDeps;

export type RuntimeUseCases = HealthBuiltUseCases[number];

type AllUseCases = RuntimeUseCases;

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...healthRuntimeUseCases(deps)];
  // Integration profiles use cases will be added in PR #3
}
