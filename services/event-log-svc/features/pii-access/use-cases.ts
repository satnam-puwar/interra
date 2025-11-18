import type { Ctx as CommonContext } from '@intterra/event-log';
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
  makeGetPIIComplianceReport,
  type Deps as GetPIIComplianceReportDeps,
} from './get-pii-compliance-report/get-pii-compliance-report.use-case';
import {
  makeGetEventAuditTrail,
  type Deps as GetEventAuditTrailDeps,
} from './get-event-audit-trail/get-event-audit-trail.use-case';

export type Ctx = CommonContext;

export type Deps = GetPIIAccessLogDeps &
  ListPIIAccessLogsDeps &
  GetHighRiskAccessesDeps &
  GetPIIComplianceReportDeps &
  GetEventAuditTrailDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeGetPIIAccessLog>,
  ReturnType<typeof makeListPIIAccessLogs>,
  ReturnType<typeof makeGetHighRiskAccesses>,
  ReturnType<typeof makeGetPIIComplianceReport>,
  ReturnType<typeof makeGetEventAuditTrail>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeGetPIIAccessLog(deps),
    makeListPIIAccessLogs(deps),
    makeGetHighRiskAccesses(deps),
    makeGetPIIComplianceReport(deps),
    makeGetEventAuditTrail(deps),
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
