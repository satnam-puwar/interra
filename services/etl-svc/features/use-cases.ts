import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';
import {
  runtimeUseCases as workflowsRuntimeUseCases,
  type BuiltUseCases as WorkflowsBuiltUseCases,
  type Deps as WorkflowsDeps,
} from './workflows/use-cases';
import {
  runtimeUseCases as warehouseRuntimeUseCases,
  type BuiltUseCases as WarehouseBuiltUseCases,
  type Deps as WarehouseDeps,
} from './warehouse/use-cases';
import {
  runtimeUseCases as integrationProfilesRuntimeUseCases,
  type BuiltUseCases as IntegrationProfilesBuiltUseCases,
  type Deps as IntegrationProfilesDeps,
} from './integration-profiles/use-cases';

export type Ctx = CommonContext;
export type Deps = HealthDeps & WorkflowsDeps & WarehouseDeps & IntegrationProfilesDeps;

export type AllUseCases =
  | HealthBuiltUseCases[number]
  | WorkflowsBuiltUseCases[number]
  | WarehouseBuiltUseCases[number]
  | IntegrationProfilesBuiltUseCases[number];

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [
    ...healthRuntimeUseCases(deps),
    ...workflowsRuntimeUseCases(deps),
    ...warehouseRuntimeUseCases(deps),
    ...integrationProfilesRuntimeUseCases(deps),
  ];
}
