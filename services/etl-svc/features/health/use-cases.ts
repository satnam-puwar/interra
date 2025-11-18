import type { Ctx } from '@intterra/event-log';
import { makeHealthCheck, type Deps as HealthCheckDeps } from './check-health/check-health.use-case';

export type { Ctx };
export type Deps = HealthCheckDeps;

export type BuiltUseCases = readonly [ReturnType<typeof makeHealthCheck>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeHealthCheck(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
