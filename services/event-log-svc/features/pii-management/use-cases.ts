import type { Ctx as CommonContext } from '@intterra/event-log';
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
import {
  makeGetClassificationRule,
  type Deps as GetClassificationRuleDeps,
} from './get-classification-rule/get-classification-rule.use-case';

export type Ctx = CommonContext;

export type Deps = CreateClassificationRuleDeps &
  GetClassificationRulesDeps &
  GetClassificationRuleDeps &
  UpdateClassificationRuleDeps &
  DeleteClassificationRuleDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateClassificationRule>,
  ReturnType<typeof makeGetClassificationRules>,
  ReturnType<typeof makeGetClassificationRule>,
  ReturnType<typeof makeUpdateClassificationRule>,
  ReturnType<typeof makeDeleteClassificationRule>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateClassificationRule(deps),
    makeGetClassificationRules(deps),
    makeGetClassificationRule(deps),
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
