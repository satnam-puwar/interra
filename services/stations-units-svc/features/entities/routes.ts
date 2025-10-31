import type { IUrlGenerator } from '@domain/interfaces/url-generator.interface';
import { type FastifyPluginCallback } from 'fastify';
import { getEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';
import type { IGetEntityAttachmentUseCase } from './get-entity-attachments/get-entity-attachments.use-case';

export interface EntityRoutesOptions {
  getEntityAttachments: IGetEntityAttachmentUseCase;
  urlGenerator: IUrlGenerator;
}

export const entityRoutes: FastifyPluginCallback<EntityRoutesOptions> = (fastify, opts, done) => {
  fastify.register(getEntityAttachmentsRoute, {
    getEntityAttachments: opts.getEntityAttachments,
    urlGenerator: opts.urlGenerator,
  });
  done();
};
