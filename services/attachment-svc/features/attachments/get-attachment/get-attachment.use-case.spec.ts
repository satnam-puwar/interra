import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { createPinoLoggingContext } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GetAttachment } from './get-attachment.use-case';
import { makeGetAttachment } from './get-attachment.use-case';

describe('GetAttachment', () => {
  let useCase: GetAttachment;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    authorizationService = createMockAuthorizationService();

    useCase = makeGetAttachment({
      attachmentRepository,
      authorizationService,
    });

    principal = createMockPrincipal();
  });

  describe('getAttachment', () => {
    it('should return attachment when found', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({}, { id: attachmentId });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { id: attachmentId },
      );

      expect(result).toEqual(mockAttachment);
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should return null when attachment not found', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { id: attachmentId },
      );

      expect(result).toBeNull();
    });
  });
});
