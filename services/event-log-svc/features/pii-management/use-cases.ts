import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  makeLogPIIAccess,
  type Deps as LogPIIAccessDeps,
} from './log-pii-access/log-pii-access.use-case';
import {
  makeGetPIIAccessLog,
  type Deps as GetPIIAccessLogDeps,
} from './get-pii-access-log/get-pii-access-log.use-case';
import {
  makeListPIIAccessLogs,
  type Deps as ListPIIAccessLogsDeps,
} from './list-pii-access-logs/list-pii-access-logs.use-case';
import {
  makeGetHighRiskAccesses,
  type Deps as GetHighRiskAccessesDeps,
} from './get-high-risk-accesses/get-high-risk-accesses.use-case';
import {
  makeCreateClassificationRule,
  type Deps as CreateClassificationRuleDeps,
} from './create-classification-rule/create-classification-rule.use-case';
import {
  makeGetClassificationRules,
  type Deps as GetClassificationRulesDeps,
} from './get-classification-rules/get-classification-rules.use-case';
import {
  makeUpdateClassificationRule,
  type Deps as UpdateClassificationRuleDeps,
} from './update-classification-rule/update-classification-rule.use-case';
import {
  makeDeleteClassificationRule,
  type Deps as DeleteClassificationRuleDeps,
} from './delete-classification-rule/delete-classification-rule.use-case';

export type Ctx = CommonContext;

export type Deps = LogPIIAccessDeps &
  GetPIIAccessLogDeps &
  ListPIIAccessLogsDeps &
  GetHighRiskAccessesDeps &
  CreateClassificationRuleDeps &
  GetClassificationRulesDeps &
  UpdateClassificationRuleDeps &
  DeleteClassificationRuleDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeLogPIIAccess>,
  ReturnType<typeof makeGetPIIAccessLog>,
  ReturnType<typeof makeListPIIAccessLogs>,
  ReturnType<typeof makeGetHighRiskAccesses>,
  ReturnType<typeof makeCreateClassificationRule>,
  ReturnType<typeof makeGetClassificationRules>,
  ReturnType<typeof makeUpdateClassificationRule>,
  ReturnType<typeof makeDeleteClassificationRule>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeLogPIIAccess(deps),
    makeGetPIIAccessLog(deps),
    makeListPIIAccessLogs(deps),
    makeGetHighRiskAccesses(deps),
    makeCreateClassificationRule(deps),
    makeGetClassificationRules(deps),
    makeUpdateClassificationRule(deps),
    makeDeleteClassificationRule(deps),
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
