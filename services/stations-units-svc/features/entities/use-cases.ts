import {
  GetEntityAttachmentsUseCase,
  type IGetEntityAttachmentUseCase,
} from './get-entity-attachments/get-entity-attachments.use-case';
import type { IAuthorizationService } from '@intterra/authz';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';

export interface EntityUseCases {
  getEntityAttachments: IGetEntityAttachmentUseCase;
}

export function buildEntityUseCases(deps: {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
}): EntityUseCases {
  const { attachmentRepository, attachmentLinkRepository, authorizationService } = deps;

  return {
    getEntityAttachments: new GetEntityAttachmentsUseCase(
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    ),
  };
}
