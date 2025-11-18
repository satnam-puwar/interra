import type { Ctx as CommonContext } from '@intterra/event-log';
import { makeCreateWorkflow, type Deps as CreateWorkflowDeps } from './create-workflow/create-workflow.use-case';
import { makeListWorkflows, type Deps as ListWorkflowsDeps } from './list-workflows/list-workflows.use-case';

export type Ctx = CommonContext;
export type Deps = CreateWorkflowDeps & ListWorkflowsDeps;

export type BuiltUseCases = readonly [ReturnType<typeof makeCreateWorkflow>, ReturnType<typeof makeListWorkflows>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeCreateWorkflow(deps), makeListWorkflows(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
