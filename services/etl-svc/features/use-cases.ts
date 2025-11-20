import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';
import {
  runtimeUseCases as odsRuntimeUseCases,
  type BuiltUseCases as ODSBuiltUseCases,
  type Deps as ODSDeps,
} from './ods/use-cases';
import {
  runtimeUseCases as integrationProfilesRuntimeUseCases,
  type BuiltUseCases as IntegrationProfilesBuiltUseCases,
  type Deps as IntegrationProfilesDeps,
} from './integration-profiles/use-cases';

export type Ctx = CommonContext;
export type Deps = HealthDeps & ODSDeps & IntegrationProfilesDeps;

export type RuntimeUseCases =
  | HealthBuiltUseCases[number]
  | ODSBuiltUseCases[number]
  | IntegrationProfilesBuiltUseCases[number];

type AllUseCases = RuntimeUseCases;

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [
    ...healthRuntimeUseCases(deps),
    ...odsRuntimeUseCases(deps),
    ...integrationProfilesRuntimeUseCases(deps),
  ];
}
