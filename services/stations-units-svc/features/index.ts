import type { AttachmentServiceDIContainer as IAttachmentServiceDIContainer } from '@domain/di-container.interface';
import { buildAttachmentLinkUseCases, type AttachmentLinkUseCases } from './attachment-links';
import { buildAttachmentUseCases, type AttachmentUseCases } from './attachments';
import { buildEntityUseCases, type EntityUseCases } from './entities';

export interface AttachmentServiceUseCases {
  attachment: AttachmentUseCases;
  attachmentLink: AttachmentLinkUseCases;
  entityUseCases: EntityUseCases;
}

export function buildAttachmentServiceUseCases(
  diContainer: IAttachmentServiceDIContainer,
): AttachmentServiceUseCases {
  const attachment = buildAttachmentUseCases(diContainer);
  const attachmentLink = buildAttachmentLinkUseCases(diContainer);
  const entityUseCases = buildEntityUseCases(diContainer);

  return {
    attachment,
    attachmentLink,
    entityUseCases,
  };
}
