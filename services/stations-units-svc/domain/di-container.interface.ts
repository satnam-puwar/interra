import type { IFileValidationService, IStorageClient, IUrlGenerator } from '@domain/interfaces';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import type { Kysely } from 'kysely';
import type { IAttachmentLinkRepository, IAttachmentRepository } from './repositories';

export interface AttachmentServiceDIContainer {
  authorizationService: IAuthorizationService;
  fileValidationService: IFileValidationService;
  urlGenerator: IUrlGenerator;
  storageClient: IStorageClient;
  db: Kysely<AttachmentDatabase>;
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
}
