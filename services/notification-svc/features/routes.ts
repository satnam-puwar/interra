import type { FastifyPluginCallback } from 'fastify/types/plugin';
import { healthRoutes, type HealthRoutesOptions } from './health';

export type NotificationRouteRegistrationOptions = HealthRoutesOptions;

export const notificationServiceRoutes: FastifyPluginCallback<NotificationRouteRegistrationOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
  });

  done();
};
