import type { IAttachmentService } from '@src/domain/interfaces';
import type { FastifyPluginCallback } from 'fastify';
import { buildCreateAttachmentRoute } from './create-attachment/create-attachment.route';
import { buildDeleteAttachmentRoute } from './delete-attachment/delete-attachment.route';
import { buildGetAttachmentRoute } from './get-attachment/get-attachment.route';
import { buildGetAttachmentDownloadRoute } from './get-attachment-download/get-attachment-download.route';
import { buildSearchAttachmentsRoute } from './search-attachments/search-attachments.route';

export function buildAttachmentRoutes(
  attachmentService: IAttachmentService,
): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildCreateAttachmentRoute(fastify, attachmentService);
    buildDeleteAttachmentRoute(fastify, attachmentService);
    buildGetAttachmentRoute(fastify, attachmentService);
    buildGetAttachmentDownloadRoute(fastify, attachmentService);
    buildSearchAttachmentsRoute(fastify, attachmentService);
    done();
  };
}
