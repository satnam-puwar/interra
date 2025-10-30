import type { FastifyPluginCallback } from 'fastify';
import { buildGetEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';
import type { IGetEntityAttachmentUseCase } from './get-entity-attachments/get-entity-attachments.use-case';
import type { IGenerateDownloadUrlUseCase } from '@features/attachments/generate-download-url/generate-download-url.use-case';

export function buildEntityRoutes(useCases: {
  getEntityAttachments: IGetEntityAttachmentUseCase;
  generateDownloadUrl: IGenerateDownloadUrlUseCase;
}): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildGetEntityAttachmentsRoute(fastify, useCases);
    done();
  };
}
