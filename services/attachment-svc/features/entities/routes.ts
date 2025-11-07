import type { IUrlGenerator } from '@domain/interfaces/url-generator.interface';
import { type FastifyPluginCallback } from 'fastify';
import { getEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';
import type { AttachmentServiceMediator } from '@src/bootstrap';

export interface EntityRoutesOptions {
  mediator: AttachmentServiceMediator;
  urlGenerator: IUrlGenerator;
}

export const entityRoutes: FastifyPluginCallback<EntityRoutesOptions> = (fastify, opts, done) => {
  fastify.register(getEntityAttachmentsRoute, {
    mediator: opts.mediator,
    urlGenerator: opts.urlGenerator,
  });
  done();
};
