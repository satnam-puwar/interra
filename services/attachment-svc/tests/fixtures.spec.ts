import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildMockedRuntimeUseCases,
  buildMockMediator,
  createMockPrincipal,
  createMockAttachmentLink,
  tenant1Id,
  user1Id,
} from './fixtures';
import type { Ctx } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

describe('buildMockedRuntimeUseCases', () => {
  it('should return mocked use cases with handle as vi.fn()', () => {
    const mockedUseCases = buildMockedRuntimeUseCases();

    // Verify all use cases have mocked handle methods
    expect(mockedUseCases['attachment-link.create']).toBeDefined();
    expect(mockedUseCases['attachment-link.create'].handle).toBeTypeOf('function');
    expect(vi.isMockFunction(mockedUseCases['attachment-link.create'].handle)).toBe(true);

    expect(mockedUseCases['attachment-link.delete']).toBeDefined();
    expect(mockedUseCases['attachment-link.delete'].handle).toBeTypeOf('function');
    expect(vi.isMockFunction(mockedUseCases['attachment-link.delete'].handle)).toBe(true);
  });

  it('should allow mocking handle method behavior', async () => {
    const mockedUseCases = buildMockedRuntimeUseCases();

    // Mock the delete use case to return successfully
    mockedUseCases['attachment-link.delete'].handle.mockResolvedValue(undefined);

    const ctx: Ctx = {
      principal: createMockPrincipal(),
      resolvedTenantId: tenant1Id,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
    };

    const result = await mockedUseCases['attachment-link.delete'].handle(ctx, {
      attachmentId: new UUID(),
      linkId: new UUID(),
    });

    expect(result).toBeUndefined();
    expect(mockedUseCases['attachment-link.delete'].handle).toHaveBeenCalledOnce();
  });

  it('should allow overriding specific use case mocks', () => {
    const customMock = vi.fn().mockRejectedValue(new NotFoundError('Link not found'));

    const mockedUseCases = buildMockedRuntimeUseCases({
      'attachment-link.delete': {
        handle: customMock,
      },
    });

    expect(mockedUseCases['attachment-link.delete'].handle).toBe(customMock);
    expect(vi.isMockFunction(mockedUseCases['attachment-link.create'].handle)).toBe(true);
  });

  it('should preserve use case keys', () => {
    const mockedUseCases = buildMockedRuntimeUseCases();

    expect(mockedUseCases['attachment-link.create'].key).toBe('attachment-link.create');
    expect(mockedUseCases['attachment-link.delete'].key).toBe('attachment-link.delete');
  });

  it('should allow verifying call arguments', async () => {
    const mockedUseCases = buildMockedRuntimeUseCases();

    const attachmentId = new UUID('550e8400-e29b-41d4-a716-446655440000');
    const linkId = new UUID('660e8400-e29b-41d4-a716-446655440000');

    const ctx: Ctx = {
      principal: createMockPrincipal({ userId: user1Id }),
      resolvedTenantId: tenant1Id,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
    };

    mockedUseCases['attachment-link.delete'].handle.mockResolvedValue(undefined);

    await mockedUseCases['attachment-link.delete'].handle(ctx, {
      attachmentId,
      linkId,
    });

    expect(mockedUseCases['attachment-link.delete'].handle).toHaveBeenCalledWith(ctx, {
      attachmentId,
      linkId,
    });
  });
});

describe('buildMockMediator', () => {
  it('should create a mediator with mocked use cases', () => {
    const useCases = buildMockedRuntimeUseCases();
    const mediator = buildMockMediator(useCases);

    expect(mediator).toBeDefined();
    expect(mediator.keys()).toContain('attachment-link.create');
    expect(mediator.keys()).toContain('attachment-link.delete');
  });

  it('should allow executing use cases through the mediator', async () => {
    const useCases = buildMockedRuntimeUseCases();
    const mockLink = createMockAttachmentLink();

    useCases['attachment-link.create'].handle.mockResolvedValue(mockLink);

    const mediator = buildMockMediator(useCases);

    const ctx: Ctx = {
      principal: createMockPrincipal(),
      resolvedTenantId: tenant1Id,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
    };

    const result = await mediator.execute('attachment-link.create', ctx, {
      attachmentId: new UUID(),
      entityType: 'IncidentReport',
      entityId: new UUID(),
      metadata: undefined,
    });

    expect(result).toBe(mockLink);
    expect(useCases['attachment-link.create'].handle).toHaveBeenCalledOnce();
  });

  it('should propagate errors from mocked use cases', async () => {
    const useCases = buildMockedRuntimeUseCases();
    const error = new NotFoundError('Link not found');

    useCases['attachment-link.delete'].handle.mockRejectedValue(error);

    const mediator = buildMockMediator(useCases);

    const ctx: Ctx = {
      principal: createMockPrincipal(),
      resolvedTenantId: tenant1Id,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
    };

    await expect(
      mediator.execute('attachment-link.delete', ctx, {
        attachmentId: new UUID(),
        linkId: new UUID(),
      }),
    ).rejects.toThrow(error);
  });
});

describe('Integration example: Testing routes with mocked mediator', () => {
  let useCases: ReturnType<typeof buildMockedRuntimeUseCases>;
  let ctx: Ctx;

  beforeEach(() => {
    useCases = buildMockedRuntimeUseCases();
    ctx = {
      principal: createMockPrincipal(),
      resolvedTenantId: tenant1Id,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
    };
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('demonstrates mocking a successful create operation', async () => {
    const mockLink = createMockAttachmentLink();
    useCases['attachment-link.create'].handle.mockResolvedValue(mockLink);

    const mediator = buildMockMediator(useCases);

    // Simulate what a route handler would do
    const result = await mediator.execute('attachment-link.create', ctx, {
      attachmentId: mockLink.attributes.attachmentId,
      entityType: 'IncidentReport',
      entityId: mockLink.attributes.entityId,
      metadata: { priority: 'high' },
    });

    expect(result).toBe(mockLink);
    expect(useCases['attachment-link.create'].handle).toHaveBeenCalledWith(
      ctx,
      expect.objectContaining({
        entityType: 'IncidentReport',
        metadata: { priority: 'high' },
      }),
    );
  });

  it('demonstrates mocking an error case', async () => {
    const error = new NotFoundError('Attachment not found');
    useCases['attachment-link.create'].handle.mockRejectedValue(error);

    const mediator = buildMockMediator(useCases);

    await expect(
      mediator.execute('attachment-link.create', ctx, {
        attachmentId: new UUID(),
        entityType: 'IncidentReport',
        entityId: new UUID(),
        metadata: undefined,
      }),
    ).rejects.toThrow('Attachment not found');
  });

  it('demonstrates overriding specific use case behavior', async () => {
    // Create with custom mock for delete
    const customDeleteMock = vi.fn().mockResolvedValue(undefined);
    const useCasesWithOverride = buildMockedRuntimeUseCases({
      'attachment-link.delete': {
        handle: customDeleteMock,
      },
    });

    const mediator = buildMockMediator(useCasesWithOverride);

    await mediator.execute('attachment-link.delete', ctx, {
      attachmentId: new UUID(),
      linkId: new UUID(),
    });

    expect(customDeleteMock).toHaveBeenCalledOnce();
  });
});
