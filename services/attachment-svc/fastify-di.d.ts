import type {
  IAttachmentService,
  IAttachmentLinkService,
  IFileValidationService,
} from '@domain/interfaces';
import type { FastifyInstance } from 'fastify';

// DI container decorations for Fastify instance
declare module 'fastify' {
  interface FastifyInstance {
    attachmentService: IAttachmentService;
    attachmentLinkService: IAttachmentLinkService;
    fileValidationService: IFileValidationService;
  }
}
