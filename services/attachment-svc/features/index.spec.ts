import { describe, it, expect, vi } from 'vitest';

// Prepare distinct sentinel objects to verify composition
const attachmentUseCasesMock = { sentinel: 'attachmentUseCases' };
const attachmentLinkUseCasesMock = { sentinel: 'attachmentLinkUseCases' };
const entityUseCasesMock = { sentinel: 'entityUseCases' };

// Mock the sub-builders before importing the module under test
vi.mock('./attachment-links', () => ({
  buildAttachmentLinkUseCases: vi.fn(() => attachmentLinkUseCasesMock),
}));

vi.mock('./attachments', () => ({
  buildAttachmentUseCases: vi.fn(() => attachmentUseCasesMock),
}));

vi.mock('./entities', () => ({
  buildEntityUseCases: vi.fn(() => entityUseCasesMock),
}));

import { buildAttachmentServiceUseCases } from './index';

describe('buildAttachmentServiceUseCases', () => {
  it('composes use cases from sub-builders and passes the DI container through', async () => {
    const diContainer = { db: {}, storageClient: {}, authorizationService: {} } as any;

    const result = buildAttachmentServiceUseCases(diContainer);

    // The composed result should include the exact objects returned by the mocks
    expect(result).toEqual({
      attachment: attachmentUseCasesMock,
      attachmentLink: attachmentLinkUseCasesMock,
      entityUseCases: entityUseCasesMock,
    });

    // Each builder should have been called with the DI container
    // Import the mocked modules to get the spy functions
    // (they were registered via vi.mock above)
    // Use dynamic import to access the mocked modules
    const attachmentLinks = await import('./attachment-links');
    const attachments = await import('./attachments');
    const entities = await import('./entities');

    expect(attachmentLinks.buildAttachmentLinkUseCases).toHaveBeenCalledWith(diContainer);
    expect(attachments.buildAttachmentUseCases).toHaveBeenCalledWith(diContainer);
    expect(entities.buildEntityUseCases).toHaveBeenCalledWith(diContainer);
  });
});
