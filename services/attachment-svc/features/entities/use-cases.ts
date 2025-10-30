import {
  GetEntityAttachmentsUseCase,
  type IGetEntityAttachmentUseCase,
} from './get-entity-attachments/get-entity-attachments.use-case';
import type { IAuthorizationService } from '@intterra/authz';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import type { IGenerateDownloadUrlUseCase } from '../attachments/generate-download-url/generate-download-url.use-case';

export interface EntityUseCases {
  getEntityAttachments: IGetEntityAttachmentUseCase;
  generateDownloadUrl: IGenerateDownloadUrlUseCase;
}

export function buildEntityUseCases(
  deps: {
    attachmentRepository: IAttachmentRepository;
    attachmentLinkRepository: IAttachmentLinkRepository;
    authorizationService: IAuthorizationService;
  },
  useCases: {
    generateDownloadUrl: IGenerateDownloadUrlUseCase;
  },
): EntityUseCases {
  const { attachmentRepository, attachmentLinkRepository, authorizationService } = deps;

  return {
    ...useCases,
    getEntityAttachments: new GetEntityAttachmentsUseCase(
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    ),
  };
}
