import type { Ctx as CommonContext } from '@intterra/event-log';
import { CreateIntegrationProfile, type Deps as CreateDeps } from './create-integration-profile.use-case';
import { ListIntegrationProfiles, type Deps as ListDeps } from './list-integration-profiles.use-case';
import { GetIntegrationProfile, type Deps as GetDeps } from './get-integration-profile.use-case';
import { UpdateIntegrationProfile, type Deps as UpdateDeps } from './update-integration-profile.use-case';
import { DeleteIntegrationProfile, type Deps as DeleteDeps } from './delete-integration-profile.use-case';
import {
  TriggerIntegrationProfileWorkflow,
  type Deps as TriggerDeps,
} from './trigger-integration-profile-workflow.use-case';
import { GetSyncedEntities, type Deps as GetSyncedDeps } from './get-synced-entities.use-case';
import { TestRunIntegrationProfile, type Deps as TestRunDeps } from './test-run-integration-profile.use-case';

export type Ctx = CommonContext;
export type Deps = CreateDeps &
  ListDeps &
  GetDeps &
  UpdateDeps &
  DeleteDeps &
  TriggerDeps &
  GetSyncedDeps &
  TestRunDeps;

export type BuiltUseCases = readonly [
  CreateIntegrationProfile,
  ListIntegrationProfiles,
  GetIntegrationProfile,
  UpdateIntegrationProfile,
  DeleteIntegrationProfile,
  TriggerIntegrationProfileWorkflow,
  GetSyncedEntities,
  TestRunIntegrationProfile,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    new CreateIntegrationProfile(deps),
    new ListIntegrationProfiles(deps),
    new GetIntegrationProfile(deps),
    new UpdateIntegrationProfile(deps),
    new DeleteIntegrationProfile(deps),
    new TriggerIntegrationProfileWorkflow(deps),
    new GetSyncedEntities(deps),
    new TestRunIntegrationProfile(deps),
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
