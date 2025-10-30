import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  createMockAttachment,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import { SearchAttachmentsUseCase } from './search-attachments.use-case';

describe('SearchAttachmentsUseCase', () => {
  let useCase: SearchAttachmentsUseCase;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();
    useCase = new SearchAttachmentsUseCase(attachmentRepository, authorizationService);
  });

  describe('searchAttachments', () => {
    it('should search attachments with criteria', async () => {
      const mockAttachments = [createMockAttachment(), createMockAttachment()];
      const mockResult = {
        data: mockAttachments,
        pagination: {
          limit: 10,
          hasMore: false,
          nextCursor: undefined,
          totalCount: 2,
        },
      };

      attachmentRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.execute({
        data: {
          criteria: {
            tenantId: principal.tenantId,
            contentType: 'application/pdf',
            limit: 10,
            sortOrder: 'desc',
          },
        },
        context: {
          principal,
          tenantId: principal.tenantId,
        },
      });

      expect(result).toEqual(mockResult);
      expect(attachmentRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: 'application/pdf',
          tenantId: principal.tenantId,
        }),
      );
    });
  });
});
