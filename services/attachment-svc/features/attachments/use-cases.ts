import type { IAuthorizationService } from '@intterra/authz';
import type { IFileValidationService, IStorageClient } from '@src/domain/interfaces';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import {
  CreateAttachmentUseCase,
  type ICreateAttachmentUseCase,
} from './create-attachment/create-attachment.use-case';
import {
  DeleteAttachmentUseCase,
  type IDeleteAttachmentUseCase,
} from './delete-attachment/delete-attachment.use-case';
import {
  GetAttachmentUseCase,
  type IGetAttachmentUseCase,
} from './get-attachment/get-attachment.use-case';
import {
  SearchAttachmentsUseCase,
  type ISearchAttachmentsUseCase,
} from './search-attachments/search-attachments.use-case';

export interface AttachmentUseCases {
  createAttachment: ICreateAttachmentUseCase;
  deleteAttachment: IDeleteAttachmentUseCase;
  getAttachment: IGetAttachmentUseCase;
  searchAttachments: ISearchAttachmentsUseCase;
}

export function buildAttachmentUseCases(deps: {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
  storageClient: IStorageClient;
  fileValidationService: IFileValidationService;
}): AttachmentUseCases {
  const {
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
    storageClient,
    fileValidationService,
  } = deps;

  const createAttachment = new CreateAttachmentUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
    storageClient,
    fileValidationService,
  );

  const deleteAttachment = new DeleteAttachmentUseCase(
    attachmentRepository,
    attachmentLinkRepository,
    authorizationService,
  );
  const getAttachment = new GetAttachmentUseCase(attachmentRepository, authorizationService);

  const searchAttachments = new SearchAttachmentsUseCase(
    attachmentRepository,
    authorizationService,
  );

  return {
    createAttachment,
    deleteAttachment,
    getAttachment,
    searchAttachments,
  };
}
