import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { logPIIAccessRoute } from './log-pii-access/log-pii-access.route';
import { getPIIAccessLogRoute } from './get-pii-access-log/get-pii-access-log.route';
import { listPIIAccessLogsRoute } from './list-pii-access-logs/list-pii-access-logs.route';
import { getHighRiskAccessesRoute } from './get-high-risk-accesses/get-high-risk-accesses.route';
import { createClassificationRuleRoute } from './create-classification-rule/create-classification-rule.route';
import { getClassificationRulesRoute } from './get-classification-rules/get-classification-rules.route';
import { updateClassificationRuleRoute } from './update-classification-rule/update-classification-rule.route';
import { deleteClassificationRuleRoute } from './delete-classification-rule/delete-classification-rule.route';

export interface PIIManagementRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildPIIManagementRoutes: FastifyPluginCallback<PIIManagementRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  // PII Access Log routes
  fastify.register(logPIIAccessRoute, { mediator });
  fastify.register(getPIIAccessLogRoute, { mediator });
  fastify.register(listPIIAccessLogsRoute, { mediator });
  fastify.register(getHighRiskAccessesRoute, { mediator });

  // PII Classification routes
  fastify.register(createClassificationRuleRoute, { mediator });
  fastify.register(getClassificationRulesRoute, { mediator });
  fastify.register(updateClassificationRuleRoute, { mediator });
  fastify.register(deleteClassificationRuleRoute, { mediator });

  done();
};
