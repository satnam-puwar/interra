import type { IAttachmentLinkService, IAttachmentService } from '@src/domain/interfaces';
import type { FastifyPluginCallback } from 'fastify';
import { buildGetEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';

export function buildEntityRoutes(
  attachmentService: IAttachmentService,
  attachmentLinkService: IAttachmentLinkService,
): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildGetEntityAttachmentsRoute(fastify, attachmentService, attachmentLinkService);
    done();
  };
}
