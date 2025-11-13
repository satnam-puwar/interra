// Feature-level route aggregator for retention-policies
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { createRetentionPolicyRoute } from './create-retention-policy/create-retention-policy.route';
import { deleteRetentionPolicyRoute } from './delete-retention-policy/delete-retention-policy.route';
import { getRetentionPolicyRoute } from './get-retention-policy/get-retention-policy.route';
import { listRetentionPoliciesRoute } from './list-retention-policies/list-retention-policies.route';
import { setDefaultRetentionPolicyRoute } from './set-default-retention-policy/set-default-retention-policy.route';
import { updateRetentionPolicyRoute } from './update-retention-policy/update-retention-policy.route';

export interface RetentionPolicyRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildRetentionPolicyRoutes: FastifyPluginCallback<RetentionPolicyRoutesOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  // Register individual routes
  fastify.register(listRetentionPoliciesRoute, { mediator });
  fastify.register(getRetentionPolicyRoute, { mediator });
  fastify.register(createRetentionPolicyRoute, { mediator });
  fastify.register(updateRetentionPolicyRoute, { mediator });
  fastify.register(setDefaultRetentionPolicyRoute, { mediator });
  fastify.register(deleteRetentionPolicyRoute, { mediator });

  done();
};
