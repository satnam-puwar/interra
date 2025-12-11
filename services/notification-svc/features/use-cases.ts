import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

export type Ctx = CommonContext;
export type Deps = HealthDeps;

export type AllUseCases = HealthBuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...healthRuntimeUseCases(deps)];
}
