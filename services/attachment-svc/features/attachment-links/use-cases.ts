import type { IAuthorizationService } from '@intterra/authz';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import {
  CreateAttachmentLinkUseCase,
  type ICreateAttachmentLinkUseCase,
} from './create-attachment-link/create-attachment-link.use-case';
import {
  DeleteAttachmentLinkUseCase,
  type IDeleteAttachmentLinkUseCase,
} from './delete-attachment-link/delete-attachment-link.use-case';
import {
  GetAttachmentLinksUseCase,
  type IGetAttachmentLinksUseCase,
} from './get-attachment-link/get-attachment-link.use-case';

export interface AttachmentLinkUseCases {
  createAttachmentLink: ICreateAttachmentLinkUseCase;
  getAttachmentLinks: IGetAttachmentLinksUseCase;
  deleteAttachmentLink: IDeleteAttachmentLinkUseCase;
}

export function buildAttachmentLinkUseCases(deps: {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
}): AttachmentLinkUseCases {
  const { attachmentRepository, attachmentLinkRepository, authorizationService } = deps;

  const createAttachmentLink = new CreateAttachmentLinkUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
  );

  const getAttachmentLinks = new GetAttachmentLinksUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
  );

  const deleteAttachmentLink = new DeleteAttachmentLinkUseCase(
    attachmentLinkRepository,
    authorizationService,
  );

  return {
    createAttachmentLink,
    getAttachmentLinks,
    deleteAttachmentLink,
  };
}
