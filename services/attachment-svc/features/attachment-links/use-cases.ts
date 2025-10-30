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
  createAttachmentLinkUseCase: ICreateAttachmentLinkUseCase;
  getAttachmentLinksUseCase: IGetAttachmentLinksUseCase;
  deleteAttachmentLinkUseCase: IDeleteAttachmentLinkUseCase;
}

export function buildAttachmentLinkUseCases(deps: {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
}): AttachmentLinkUseCases {
  const { attachmentRepository, attachmentLinkRepository, authorizationService } = deps;

  const createAttachmentLinkUseCase = new CreateAttachmentLinkUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
  );

  const getAttachmentLinksUseCase = new GetAttachmentLinksUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
  );

  const deleteAttachmentLinkUseCase = new DeleteAttachmentLinkUseCase(
    attachmentLinkRepository,
    authorizationService,
  );

  return {
    createAttachmentLinkUseCase,
    getAttachmentLinksUseCase,
    deleteAttachmentLinkUseCase,
  };
}
