import type { IUrlGenerator } from '@domain/interfaces';
import type { FastifyPluginCallback } from 'fastify';
import { createAttachmentRoute } from './create-attachment/create-attachment.route';
import { deleteAttachmentRoute } from './delete-attachment/delete-attachment.route';
import { getAttachmentDownloadRoute } from './get-attachment-download/get-attachment-download.route';
import { getAttachmentRoute } from './get-attachment/get-attachment.route';
import { searchAttachmentsRoute } from './search-attachments/search-attachments.route';
import type { AttachmentUseCases } from './use-cases';

export interface AttachmentRoutesOptions {
  useCases: AttachmentUseCases;
  urlGenerator: IUrlGenerator;
}

export const buildAttachmentRoutes: FastifyPluginCallback<AttachmentRoutesOptions> = (
  fastify,
  opts,
  done,
) => {
  const { useCases } = opts;
  fastify.register(createAttachmentRoute, { createAttachment: useCases.createAttachment });
  fastify.register(deleteAttachmentRoute, { deleteAttachment: useCases.deleteAttachment });
  fastify.register(getAttachmentRoute, { getAttachment: useCases.getAttachment });
  fastify.register(getAttachmentDownloadRoute, {
    urlGenerator: opts.urlGenerator,
  });
  fastify.register(searchAttachmentsRoute, { searchAttachments: useCases.searchAttachments });
  done();
};
