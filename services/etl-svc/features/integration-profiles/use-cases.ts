import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  CreateIntegrationProfile,
  type Deps as CreateDeps,
} from './create-integration-profile/create-integration-profile.use-case';
import {
  ListIntegrationProfiles,
  type Deps as ListDeps,
} from './list-integration-profiles/list-integration-profiles.use-case';
import {
  GetIntegrationProfile,
  type Deps as GetDeps,
} from './get-integration-profile/get-integration-profile.use-case';

export type Ctx = CommonContext;
export type Deps = CreateDeps & ListDeps & GetDeps;

export type BuiltUseCases = readonly [CreateIntegrationProfile, ListIntegrationProfiles, GetIntegrationProfile];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    new CreateIntegrationProfile(deps),
    new ListIntegrationProfiles(deps),
    new GetIntegrationProfile(deps),
  ] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
