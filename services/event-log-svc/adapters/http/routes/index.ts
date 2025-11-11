import type {
  IEventService,
  IEventTypeService,
  IPIIAccessLogService,
  IPIIClassificationService,
  IRetentionPolicyService,
} from '@domain/interfaces/';
import type { FastifyInstance } from 'fastify';
import { eventTypeRoutes } from './event-types.route';
import { eventRoutes } from './events.route';
import { piiAccessLogRoutes } from './pii-access-log.route';
import { piiClassificationRoutes } from './pii-classification.route';
import { retentionPoliciesRoutes } from './retention-policies.route';

export interface RouteServices {
  retentionPolicyService: IRetentionPolicyService;
  piiAccessLogService: IPIIAccessLogService;
  piiClassificationService: IPIIClassificationService;
  eventTypeService: IEventTypeService;
  eventService: IEventService;
}

export async function registerEventLogRoutes(fastify: FastifyInstance, services: RouteServices): Promise<void> {
  // Register all route groups with /api/v1 prefix
  await fastify.register(
    async fastify => {
      await fastify.register(eventRoutes, { eventService: services.eventService });
      await fastify.register(eventTypeRoutes, { eventTypeService: services.eventTypeService });
      await fastify.register(retentionPoliciesRoutes, { retentionPolicyService: services.retentionPolicyService });
      await fastify.register(piiAccessLogRoutes, { piiAccessLogService: services.piiAccessLogService });
      await fastify.register(piiClassificationRoutes, {
        piiClassificationService: services.piiClassificationService,
      });
    },
    { prefix: '/api/v1' },
  );
}
