import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import { GetAttachmentUseCase } from './get-attachment.use-case';

describe('GetAttachmentUseCase', () => {
  let useCase: GetAttachmentUseCase;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    authorizationService = createMockAuthorizationService();

    useCase = new GetAttachmentUseCase(attachmentRepository, authorizationService);

    principal = createMockPrincipal();
  });

  describe('getAttachment', () => {
    it('should return attachment when found', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({}, { id: attachmentId });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);

      const result = await useCase.execute({
        data: { id: attachmentId },
        context: { principal, tenantId: principal.tenantId },
      });

      expect(result).toEqual(mockAttachment);
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should return null when attachment not found', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      const result = await useCase.execute({
        data: { id: attachmentId },
        context: { principal, tenantId: principal.tenantId },
      });

      expect(result).toBeNull();
    });
  });
});
