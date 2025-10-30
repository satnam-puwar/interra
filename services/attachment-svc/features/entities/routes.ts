import type { IGenerateDownloadUrlUseCase } from '@features/attachments/generate-download-url/generate-download-url.use-case';
import { type FastifyPluginCallback } from 'fastify';
import { getEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';
import type { IGetEntityAttachmentUseCase } from './get-entity-attachments/get-entity-attachments.use-case';

export interface EntityRoutesOptions {
  getEntityAttachments: IGetEntityAttachmentUseCase;
  generateDownloadUrl: IGenerateDownloadUrlUseCase;
}

export const entityRoutes: FastifyPluginCallback<EntityRoutesOptions> = (fastify, opts, done) => {
  fastify.register(getEntityAttachmentsRoute, {
    getEntityAttachments: opts.getEntityAttachments,
    generateDownloadUrl: opts.generateDownloadUrl,
  });
  done();
};
