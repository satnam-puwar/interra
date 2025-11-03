import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { createPinoLoggingContext } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentLink,
  createMockAttachmentLinkRepository,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GetEntityAttachments } from './get-entity-attachments.use-case';
import { makeGetEntityAttachments } from './get-entity-attachments.use-case';

describe('GetEntityAttachments', () => {
  let useCase: GetEntityAttachments;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();

    useCase = makeGetEntityAttachments({
      attachmentLinkRepository,
      attachmentRepository,
      authorizationService,
    });
  });
  describe('getEntityAttachments', () => {
    it('should return attachments linked to entity grouped by attachment', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment1 = createMockAttachment();
      const attachment2 = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment1.id,
        entityId,
        entityType,
      });
      const link2 = createMockAttachmentLink({
        attachmentId: attachment2.id,
        entityId,
        entityType,
      });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById
        .mockResolvedValueOnce(attachment1)
        .mockResolvedValueOnce(attachment2);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { entityType, entityId },
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ attachment: attachment1, links: [link1] });
      expect(result[1]).toEqual({ attachment: attachment2, links: [link2] });
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should group multiple links for the same attachment', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment.id,
        entityId,
        entityType,
        metadata: { category: 'evidence' },
      });
      const link2 = createMockAttachmentLink({
        attachmentId: attachment.id,
        entityId,
        entityType,
        metadata: { category: 'report' },
      });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById.mockResolvedValue(attachment);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { entityType, entityId },
      );

      expect(result).toHaveLength(1);
      expect(result[0].attachment).toEqual(attachment);
      expect(result[0].links).toHaveLength(2);
      expect(result[0].links).toContain(link1);
      expect(result[0].links).toContain(link2);
    });

    it('should filter out null attachments', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment1 = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment1.id,
        entityId,
        entityType,
      });
      const link2 = createMockAttachmentLink({ entityId, entityType });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById.mockResolvedValueOnce(attachment1).mockResolvedValueOnce(null);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { entityType, entityId },
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ attachment: attachment1, links: [link1] });
    });

    it('should return empty array when no links exist', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      attachmentLinkRepository.findByEntity.mockResolvedValue([]);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { entityType, entityId },
      );

      expect(result).toEqual([]);
    });
  });
});
