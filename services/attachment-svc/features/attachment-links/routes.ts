import type { FastifyPluginCallback } from 'fastify';
import { createAttachmentLinkRoute } from './create-attachment-link/create-attachment-link.route';
import { deleteAttachmentLinkRoute } from './delete-attachment-link/delete-attachment-link.route';
import { getAttachmentLinkRoute } from './get-attachment-link/get-attachment-link.route';
import type { AttachmentServiceMediator } from '@src/bootstrap';

export interface AttachmentLinkRouteOptions {
  mediator: AttachmentServiceMediator;
}

export const attachmentLinkRoutes: FastifyPluginCallback<AttachmentLinkRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.register(createAttachmentLinkRoute, opts);
  fastify.register(getAttachmentLinkRoute, opts);
  fastify.register(deleteAttachmentLinkRoute, opts);
  done();
};
