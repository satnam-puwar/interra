import type { FastifyPluginCallback } from 'fastify/types/plugin';
import { type EventTypeRoutesOptions, buildEventTypeRoutes } from './event-types';
import { type EventRoutesOptions, eventRoutes } from './events';
import { type HealthRoutesOptions, healthRoutes } from './health';
import { type PIIAccessRoutesOptions, piiAccessRoutes } from './pii-access';
import { type PIIManagementRoutesOptions, piiManagementRoutes } from './pii-management';
import { type RetentionPolicyRoutesOptions, retentionPolicyRoutes } from './retention-policies';

export type EventLogRouteRegistrationOptions = HealthRoutesOptions &
  EventRoutesOptions &
  EventTypeRoutesOptions &
  RetentionPolicyRoutesOptions &
  PIIManagementRoutesOptions &
  PIIAccessRoutesOptions;

export const eventLogServiceRoutes: FastifyPluginCallback<EventLogRouteRegistrationOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.register(healthRoutes, {
    mediator,
    prefix: 'health',
  });

  fastify.register(buildEventTypeRoutes, {
    mediator,
    prefix: '/v1/event-types',
  });

  fastify.register(eventRoutes, {
    mediator,
    prefix: '/v1/events',
  });

  fastify.register(retentionPolicyRoutes, {
    mediator,
    prefix: '/v1/retention-policies',
  });

  fastify.register(piiManagementRoutes, {
    mediator,
    prefix: '/v1/pii',
  });

  fastify.register(piiAccessRoutes, {
    mediator,
    prefix: '/v1/pii/access',
  });

  done();
};
