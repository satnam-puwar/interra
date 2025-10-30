import type { FastifyPluginCallback } from 'fastify';
import { buildCreateAttachmentRoute } from './create-attachment/create-attachment.route';
import { buildDeleteAttachmentRoute } from './delete-attachment/delete-attachment.route';
import { buildGetAttachmentDownloadRoute } from './get-attachment-download/get-attachment-download.route';
import { buildGetAttachmentRoute } from './get-attachment/get-attachment.route';
import { buildSearchAttachmentsRoute } from './search-attachments/search-attachments.route';
import type { AttachmentUseCases } from './use-cases';

export function buildAttachmentRoutes(useCases: AttachmentUseCases): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildCreateAttachmentRoute(fastify, useCases.createAttachment);
    buildDeleteAttachmentRoute(fastify, useCases.deleteAttachment);
    buildGetAttachmentRoute(fastify, useCases.getAttachment);
    buildGetAttachmentDownloadRoute(fastify, useCases.generateDownloadUrl);
    buildSearchAttachmentsRoute(fastify, useCases.searchAttachments);
    done();
  };
}
