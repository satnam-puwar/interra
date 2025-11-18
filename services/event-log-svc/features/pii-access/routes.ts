import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { getPIIAccessLogRoute } from '../pii-access/get-pii-access-log/get-pii-access-log.route';
import { listPIIAccessLogsRoute } from '../pii-access/list-pii-access-logs/list-pii-access-logs.route';
import { getHighRiskAccessesRoute } from '../pii-access/get-high-risk-accesses/get-high-risk-accesses.route';
import { getPIIComplianceReportRoute } from './get-pii-compliance-report/get-pii-compliance-report.route';
import { getEventAuditTrail } from './get-event-audit-trail/get-event-audit-trail.route';

export interface PIIAccessRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildPIIAccessRoutes: FastifyPluginCallback<PIIAccessRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  // PII Access Log routes
  fastify.register(getPIIAccessLogRoute, { mediator });
  fastify.register(listPIIAccessLogsRoute, { mediator });
  fastify.register(getHighRiskAccessesRoute, { mediator });
  fastify.register(getPIIComplianceReportRoute, { mediator });
  fastify.register(getEventAuditTrail, { mediator });

  done();
};
