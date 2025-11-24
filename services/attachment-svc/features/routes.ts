import type { FastifyPluginCallback } from 'fastify/types/plugin';
import { type AttachmentLinkRouteOptions, attachmentLinkRoutes } from './attachment-links';
import { type AttachmentRoutesOptions, attachmentRoutes } from './attachments';
import { entityRoutes, type EntityRoutesOptions } from './entities';
import { healthRoutes, type HealthRoutesOptions } from './health';

export type AttachmentRouteRegistrationOptions = HealthRoutesOptions &
  AttachmentRoutesOptions &
  AttachmentLinkRouteOptions &
  EntityRoutesOptions;

export const attachmentServiceRoutes: FastifyPluginCallback<AttachmentRouteRegistrationOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator, urlGenerator } = opts;

  fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
  });

  fastify.register(attachmentLinkRoutes, {
    mediator,
    prefix: '/attachments/:attachmentId/links',
  });

  fastify.register(attachmentRoutes, {
    mediator,
    urlGenerator,
    prefix: '/attachments',
  });

  fastify.register(entityRoutes, {
    mediator,
    urlGenerator,
    prefix: '/entities',
  });
  done();
};
