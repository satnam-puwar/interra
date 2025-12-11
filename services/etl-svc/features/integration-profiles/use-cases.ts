import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  CreateIntegrationProfile,
  type Deps as CreateDeps,
} from './create-integration-profile/create-integration-profile.use-case';
import {
  DeleteIntegrationProfile,
  type Deps as DeleteDeps,
} from './delete-integration-profile/delete-integration-profile.use-case';

export type Ctx = CommonContext;
export type Deps = CreateDeps & DeleteDeps;

export type BuiltUseCases = readonly [CreateIntegrationProfile, DeleteIntegrationProfile];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [new CreateIntegrationProfile(deps), new DeleteIntegrationProfile(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
