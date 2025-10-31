import { UUID } from '@intterra/shared-domain/value-objects';
import { buildMediator } from './bootstrap';
import {
  key as createAttachmentLink,
  type Request,
} from './features/attachment-links/create-attachment-link/create-attachment-link.use-case';
import {
  createMockAttachment,
  createMockAttachmentLink,
  createMockAttachmentLinkRepository,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from './tests/fixtures';
import { createPinoLoggingContext, type Ctx } from '@intterra/shared-domain/mediator';
import { describe, expect, it } from 'vitest';
import type { Deps } from './features/use-cases';

describe('Attachment Service Mediator', () => {
  it('should create an attachment link', async () => {
    const attachmentRepository = createMockAttachmentRepository();
    const attachment = createMockAttachment();
    attachmentRepository.findById.mockResolvedValue(attachment);

    const attachmentLinkRepository = createMockAttachmentLinkRepository();
    const mockAttachmentLink = createMockAttachmentLink({
      attachmentId: new UUID(),
      entityType: 'incident',
      entityId: new UUID(),
      metadata: {},
    });

    attachmentLinkRepository.create.mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 200));
      return mockAttachmentLink;
    });

    const authorizationService = createMockAuthorizationService();
    authorizationService.enforceOrThrow.mockResolvedValue();

    const deps: Deps = {
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    };

    const mediator = buildMediator(deps);

    const ctx: Ctx = {
      principal: createMockPrincipal(),
      logger: createPinoLoggingContext().logger,
    };

    const request: Request = {
      tenantId: ctx.principal.tenantId,
      attachmentId: mockAttachmentLink.attributes.attachmentId,
      entityType: 'incident',
      entityId: mockAttachmentLink.attributes.entityId,
      metadata: {},
    };
    // Execute through the mediator
    const response = await mediator.execute(createAttachmentLink, ctx, request);

    expect(response).toBeDefined();
    expect(response.attributes.attachmentId).toEqual(request.attachmentId);
    expect(response.attributes.entityType).toEqual(request.entityType);
    expect(response.attributes.entityId).toEqual(request.entityId);
  });
});
