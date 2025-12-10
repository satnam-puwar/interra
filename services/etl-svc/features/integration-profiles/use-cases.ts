import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  CreateIntegrationProfile,
  type Deps as CreateDeps,
} from './create-integration-profile/create-integration-profile.use-case';

export type Ctx = CommonContext;
export type Deps = CreateDeps;

export type BuiltUseCases = readonly [CreateIntegrationProfile];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [new CreateIntegrationProfile(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
