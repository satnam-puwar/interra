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
    fastify => {
      eventRoutes(fastify, services.eventService);
      eventTypeRoutes(fastify, services.eventTypeService);
      retentionPoliciesRoutes(fastify, services.retentionPolicyService);
      piiAccessLogRoutes(fastify, services.piiAccessLogService);
      piiClassificationRoutes(fastify, services.piiClassificationService);
    },
    { prefix: '/api/v1' },
  );
}
