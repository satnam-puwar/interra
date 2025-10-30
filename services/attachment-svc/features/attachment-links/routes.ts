import type { FastifyPluginCallback } from 'fastify';
import { createAttachmentLinkRoute } from './create-attachment-link/create-attachment-link.route';
import { deleteAttachmentLinkRoute } from './delete-attachment-link/delete-attachment-link.route';
import { getAttachmentLinkRoute } from './get-attachment-link/get-attachment-link.route';
import type { AttachmentLinkUseCases } from './use-cases';

export interface AttachmentLinkRouteOptions {
  useCases: AttachmentLinkUseCases;
}

export const attachmentLinkRoutes: FastifyPluginCallback<AttachmentLinkRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { useCases } = opts;
  fastify.register(createAttachmentLinkRoute, useCases);
  fastify.register(getAttachmentLinkRoute, useCases);
  fastify.register(deleteAttachmentLinkRoute, useCases);
  done();
};
