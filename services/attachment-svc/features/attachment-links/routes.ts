import type { FastifyPluginCallback } from 'fastify';
import { buildCreateAttachmentLinkRoute } from './create-attachment-link/create-attachment-link.route';
import { buildDeleteAttachmentLinkRoute } from './delete-attachment-link/delete-attachment-link.route';
import { getAttachmentLinkRoute } from './get-attachment-link/get-attachment-link.route';
import type { AttachmentLinkUseCases } from './use-cases';

export function buildAttachmentLinkRoutes(useCases: AttachmentLinkUseCases): FastifyPluginCallback {
  return (fastify, _options, done) => {
    buildCreateAttachmentLinkRoute(fastify, useCases.createAttachmentLinkUseCase);
    getAttachmentLinkRoute(fastify, useCases.getAttachmentLinksUseCase);
    buildDeleteAttachmentLinkRoute(fastify, useCases.deleteAttachmentLinkUseCase);
    done();
  };
}
