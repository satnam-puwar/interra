import type { IAttachmentLinkService } from '@src/domain/interfaces';
import type { FastifyPluginCallback } from 'fastify';
import { buildCreateAttachmentLinkRoute } from './create-attachment-link/create-attachment-link.route';
import { buildDeleteAttachmentLinkRoute } from './delete-attachment-link/delete-attachment-link.route';
import { getAttachmentLinkRoute } from './get-attachment-link/get-attachment-link.route';

export function buildAttachmentLinkRoutes(
  attachmentLinkService: IAttachmentLinkService,
): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildCreateAttachmentLinkRoute(fastify, attachmentLinkService);
    getAttachmentLinkRoute(fastify, attachmentLinkService);
    buildDeleteAttachmentLinkRoute(fastify, attachmentLinkService);
    done();
  };
}
