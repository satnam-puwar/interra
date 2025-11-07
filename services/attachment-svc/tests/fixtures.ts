import { Attachment, AttachmentLink, type AttachmentAttributes, type AttachmentLinkAttributes } from '@domain/entities';
import type { IFileValidationService, IStorageClient, IUrlGenerator } from '@domain/interfaces';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { EventContext, IEventLogPublisher } from '@intterra/event-log';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import type { AppTokenPayload } from '@intterra/http';
import { createPinoLoggingContext, Mediator } from '@intterra/mediator';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { AllUseCases, UseCaseKey, UseCaseMap } from '@src/features/use-cases';
import { runtimeUseCases } from '@src/features/use-cases';
import { vi, type MockedObject } from 'vitest';

export function createMockAttachment(
  overrides?: Partial<AttachmentAttributes>,
  metadataOverrides: Partial<EntityMetadata> = {},
): Attachment {
  const now = new Date();
  return Attachment.create(
    {
      tenantId: new UUID(),
      storageUri: 'https://storage.blob.core.windows.net/attachments/test.pdf',
      fileName: 'test.pdf',
      fileDescription: 'Test file',
      fileSize: 1024,
      fileHash: 'abc123def456',
      contentType: 'application/pdf',
      version: 1,
      ...overrides,
    },
    {
      createdAt: now,
      createdBy: new UUID(),
      updatedAt: now,
      updatedBy: new UUID(),
      isDeleted: false,
      ...metadataOverrides,
    },
  );
}

export function createMockAttachmentLink(
  overrides?: Partial<AttachmentLinkAttributes>,
  metadataOverrides: Partial<EntityMetadata> = {},
): AttachmentLink {
  return AttachmentLink.create(
    {
      tenantId: new UUID(),
      attachmentId: new UUID(),
      entityType: 'IncidentReport',
      entityId: new UUID(),
      metadata: { priority: 'high' },
      version: 1,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      createdBy: new UUID(),
      updatedAt: new Date(),
      updatedBy: new UUID(),
      ...metadataOverrides,
    },
  );
}

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

export function createMockUserPayload(overrides?: Partial<AppTokenPayload>): AppTokenPayload {
  return {
    sessionId: crypto.randomUUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
    ...overrides,
  };
}

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

export function createMockAttachmentRepository(): MockedObject<IAttachmentRepository> {
  return {
    findById: vi.fn(),
    findByIds: vi.fn(),
    findByHash: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
  } as unknown as MockedObject<IAttachmentRepository>;
}

export function createMockAttachmentLinkRepository(): MockedObject<IAttachmentLinkRepository> {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByEntity: vi.fn(),
    findByAttachment: vi.fn(),
    delete: vi.fn(),
  } as unknown as MockedObject<IAttachmentLinkRepository>;
}

export function createMockAuthorizationService(): MockedObject<IAuthorizationService> {
  return {
    can: vi.fn(),
    enforceOrThrow: vi.fn(),
  } as unknown as MockedObject<IAuthorizationService>;
}

export function createMockStorageClient(): MockedObject<IStorageClient> {
  return {
    isHealthy: vi.fn().mockResolvedValue(true),
    calculateSHA256: vi.fn(),
    deleteFile: vi.fn(),
    uploadFile: vi.fn(),
    generateDownloadUrl: vi.fn(),
  } as unknown as MockedObject<IStorageClient>;
}

export function createMockFileValidationService(): MockedObject<IFileValidationService> {
  return {
    validateFile: vi.fn(),
  } as unknown as MockedObject<IFileValidationService>;
}

export function createMockUrlGenerator(): MockedObject<IUrlGenerator> {
  return {
    generateAttachmentDownloadUrl: vi.fn(),
  } as unknown as MockedObject<IUrlGenerator>;
}

export function createMockDatabaseService(): MockedObject<IDatabaseService> {
  return {
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  } as unknown as MockedObject<IDatabaseService>;
}

export function createMockEventLogPublisher(): MockedObject<IEventLogPublisher> {
  return {
    publish: vi.fn(),
    publishBatch: vi.fn(),
    close: vi.fn(),
  };
}

/**
 * Builds mocked use case objects with the handle method as a vi.fn() mock.
 * This allows you to mock the behavior of individual use cases in tests.
 *
 * @example
 * ```typescript
 * const mockedUseCases = buildMockedRuntimeUseCases();
 * mockedUseCases['attachment-link.create'].handle.mockResolvedValue(mockResponse);
 *
 * // Or with overrides
 * const mockedUseCases = buildMockedRuntimeUseCases({
 *   'attachment-link.delete': {
 *     handle: vi.fn().mockRejectedValue(new NotFoundError('Link not found'))
 *   }
 * });
 * ```
 */
export function buildMockedRuntimeUseCases(
  overrides: Partial<Record<UseCaseKey, Partial<{ handle: MockedObject<AllUseCases>['handle'] }>>> = {},
): Record<UseCaseKey, MockedObject<AllUseCases>> {
  const useCases = runtimeUseCases({
    attachmentRepository: createMockAttachmentRepository(),
    attachmentLinkRepository: createMockAttachmentLinkRepository(),
    authorizationService: createMockAuthorizationService(),
    fileValidationService: createMockFileValidationService(),
    storageClient: createMockStorageClient(),
    dbService: createMockDatabaseService(),
  });

  const mockedUseCases = {} as Record<UseCaseKey, MockedObject<AllUseCases>>;

  for (const useCase of useCases) {
    const { key } = useCase as AllUseCases;
    const override = overrides[key];

    mockedUseCases[key] = {
      key,
      handle: override?.handle ?? vi.fn(),
    } as MockedObject<AllUseCases>;
  }

  return mockedUseCases;
}

export function buildMockMediator(useCases: Record<UseCaseKey, MockedObject<AllUseCases>>): AttachmentServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: Object.values(useCases),
    middleware: [],
  });
}

export function buildMockedContext(
  overrides: {
    principal?: Principal;
    resolvedTenantId?: UUID;
  } = {},
): Ctx {
  const principal = overrides.principal ?? createMockPrincipal();
  const resolvedTenantId = overrides.resolvedTenantId ?? principal.tenantId;
  const logger = createPinoLoggingContext();
  const eventCtx: EventContext = {
    service: 'attachment-svc',
    userId: principal.userId,
    tenantId: resolvedTenantId,
    occurredAt: new Date().toISOString(),
  };
  const events = createEventLoggingContext(eventCtx);
  return {
    principal,
    resolvedTenantId,
    ...logger,
    ...events,
  };
}
