import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  buildMockedContext,
  createMockAttachment,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../use-cases';
import type { SearchAttachments } from './search-attachments.use-case';
import { makeSearchAttachments } from './search-attachments.use-case';

describe('SearchAttachments', () => {
  let useCase: SearchAttachments;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;
  let ctx: Ctx;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();
    ctx = buildMockedContext({ principal });

    useCase = makeSearchAttachments({
      attachmentRepository,
      authorizationService,
    });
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

      const result = await useCase.handle(ctx, {
        criteria: {
          contentType: 'application/pdf',
          limit: 10,
          sortOrder: 'desc',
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
