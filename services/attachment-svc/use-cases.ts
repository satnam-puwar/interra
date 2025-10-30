import type { AttachmentServiceDIContainer } from './di';
import {
  buildAttachmentLinkUseCases,
  type AttachmentLinkUseCases,
} from './features/attachment-links';
import { buildAttachmentUseCases, type AttachmentUseCases } from './features/attachments';
import { buildEntityUseCases, type EntityUseCases } from './features/entities';

export interface AttachmentServiceUseCases {
  attachment: AttachmentUseCases;
  attachmentLink: AttachmentLinkUseCases;
  entityUseCases: EntityUseCases;
}

export function buildAttachmentServiceUseCases(
  diContainer: AttachmentServiceDIContainer,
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
