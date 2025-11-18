import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { createClassificationRuleRoute } from './create-classification-rule/create-classification-rule.route';
import { getClassificationRulesRoute } from './get-classification-rules/get-classification-rules.route';
import { getClassificationRuleRoute } from './get-classification-rule/get-classification-rule.route';
import { updateClassificationRuleRoute } from './update-classification-rule/update-classification-rule.route';
import { deleteClassificationRuleRoute } from './delete-classification-rule/delete-classification-rule.route';

export interface PIIManagementRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildPIIManagementRoutes: FastifyPluginCallback<PIIManagementRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  // PII Classification routes
  fastify.register(createClassificationRuleRoute, { mediator });
  fastify.register(getClassificationRulesRoute, { mediator });
  fastify.register(getClassificationRuleRoute, { mediator });
  fastify.register(updateClassificationRuleRoute, { mediator });
  fastify.register(deleteClassificationRuleRoute, { mediator });

  done();
};
