import type { IEventService } from '@domain/interfaces/event-service';
import type { IEventTypeService } from '@domain/interfaces/event-type-service';
import type { FastifyInstance } from 'fastify';
import type { IPIIAccessLogService } from '../../../domain/interfaces/pii-access-log-service';
import type { IPIIClassificationService } from '../../../domain/interfaces/pii-classification-service';
import type { IRetentionPolicyService } from '../../../domain/interfaces/retention-policy-service';
import { eventRoutes } from './events.route';
import { piiAccessLogRoutes } from './pii-access-log.route';
import { piiClassificationRoutes } from './pii-classification.route';
import { retentionPoliciesRoutes } from './retention-policies.route';
import { eventTypeRoutes } from './event-types.route';

export interface RouteServices {
  retentionPolicyService: IRetentionPolicyService;
  piiAccessLogService: IPIIAccessLogService;
  piiClassificationService: IPIIClassificationService;
  eventTypeService: IEventTypeService;
  eventService: IEventService;
}

export async function registerEventLogRoutes(
  fastify: FastifyInstance,
  services: RouteServices,
): Promise<void> {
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
