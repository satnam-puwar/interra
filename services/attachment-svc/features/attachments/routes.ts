import type { IUrlGenerator } from '@domain/interfaces';
import type { FastifyPluginCallback } from 'fastify';
import { createAttachmentRoute } from './create-attachment/create-attachment.route';
import { deleteAttachmentRoute } from './delete-attachment/delete-attachment.route';
import { getAttachmentDownloadRoute } from './get-attachment-download/get-attachment-download.route';
import { getAttachmentRoute } from './get-attachment/get-attachment.route';
import { searchAttachmentsRoute } from './search-attachments/search-attachments.route';
import type { AttachmentServiceMediator } from '@src/bootstrap';

export interface AttachmentRoutesOptions {
  mediator: AttachmentServiceMediator;
  urlGenerator: IUrlGenerator;
}

export const buildAttachmentRoutes: FastifyPluginCallback<AttachmentRoutesOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator, urlGenerator } = opts;
  fastify.register(createAttachmentRoute, { mediator });
  fastify.register(deleteAttachmentRoute, { mediator });
  fastify.register(getAttachmentRoute, { mediator });
  fastify.register(getAttachmentDownloadRoute, {
    urlGenerator,
  });
  fastify.register(searchAttachmentsRoute, { mediator });
  done();
};
