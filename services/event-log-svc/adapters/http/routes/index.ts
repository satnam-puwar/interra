import type { FastifyInstance } from 'fastify';
import type { IRetentionPolicyService } from '../../../domain/interfaces/retention-policy-service';
import type { IPIIAccessLogService } from '../../../domain/interfaces/pii-access-log-service';
import type { IPIIClassificationService } from '../../../domain/interfaces/pii-classification-service';
import { retentionPoliciesRoutes } from './retention-policies.route';
import { piiAccessLogRoutes } from './pii-access-log.route';
import { piiClassificationRoutes } from './pii-classification.route';

export interface RouteServices {
  retentionPolicyService: IRetentionPolicyService;
  piiAccessLogService: IPIIAccessLogService;
  piiClassificationService: IPIIClassificationService;
}

export async function registerEventLogRoutes(
  fastify: FastifyInstance,
  services: RouteServices,
): Promise<void> {
  // Register all route groups with /api/v1 prefix
  await fastify.register(
    fastify => {
      retentionPoliciesRoutes(fastify, services.retentionPolicyService);
      piiAccessLogRoutes(fastify, services.piiAccessLogService);
      piiClassificationRoutes(fastify, services.piiClassificationService);
    },
    { prefix: '/api/v1' },
  );
}
