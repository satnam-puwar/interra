import type { FastifyPluginCallback } from 'fastify/types/plugin';
import { healthRoutes, type HealthRoutesOptions } from './health';

export type AttachmentRouteRegistrationOptions = HealthRoutesOptions;

export const attachmentServiceRoutes: FastifyPluginCallback<AttachmentRouteRegistrationOptions> = (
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
