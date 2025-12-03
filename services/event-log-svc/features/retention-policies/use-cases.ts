// Feature-level use case aggregator for retention-policies
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  makeCreateRetentionPolicy,
  type Deps as CreateRetentionPolicyDeps,
} from './create-retention-policy/create-retention-policy.use-case';
import {
  makeDeleteRetentionPolicy,
  type Deps as DeleteRetentionPolicyDeps,
} from './delete-retention-policy/delete-retention-policy.use-case';
import {
  makeGetRetentionPolicy,
  type Deps as GetRetentionPolicyDeps,
} from './get-retention-policy/get-retention-policy.use-case';
import {
  makeListRetentionPolicies,
  type Deps as ListRetentionPoliciesDeps,
} from './list-retention-policies/list-retention-policies.use-case';
import {
  makeSetDefaultRetentionPolicy,
  type Deps as SetDefaultRetentionPolicyDeps,
} from './set-default-retention-policy/set-default-retention-policy.use-case';
import {
  makeUpdateRetentionPolicy,
  type Deps as UpdateRetentionPolicyDeps,
} from './update-retention-policy/update-retention-policy.use-case';

// Context and Dependencies
export type Ctx = CommonContext;
export type Deps = CreateRetentionPolicyDeps &
  DeleteRetentionPolicyDeps &
  GetRetentionPolicyDeps &
  ListRetentionPoliciesDeps &
  SetDefaultRetentionPolicyDeps &
  UpdateRetentionPolicyDeps;

// Tuple builder to preserve literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateRetentionPolicy>,
  ReturnType<typeof makeDeleteRetentionPolicy>,
  ReturnType<typeof makeGetRetentionPolicy>,
  ReturnType<typeof makeListRetentionPolicies>,
  ReturnType<typeof makeSetDefaultRetentionPolicy>,
  ReturnType<typeof makeUpdateRetentionPolicy>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateRetentionPolicy(deps),
    makeDeleteRetentionPolicy(deps),
    makeGetRetentionPolicy(deps),
    makeListRetentionPolicies(deps),
    makeSetDefaultRetentionPolicy(deps),
    makeUpdateRetentionPolicy(deps),
  ] as const;
}

// Types for mediator generics
export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// Runtime array to inject into the Mediator
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
