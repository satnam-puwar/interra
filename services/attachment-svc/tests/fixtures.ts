import {
  Attachment,
  AttachmentLink,
  type AttachmentAttributes,
  type AttachmentLinkAttributes,
} from '@domain/entities';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IFileValidationService, IStorageClient } from '@src/domain/interfaces';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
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
    calculateSHA256: vi.fn(),
    uploadFile: vi.fn(),
    generateDownloadUrl: vi.fn(),
  } as unknown as MockedObject<IStorageClient>;
}

export function createMockFileValidationService(): MockedObject<IFileValidationService> {
  return {
    validateFile: vi.fn(),
  } as unknown as MockedObject<IFileValidationService>;
}

export function createMockUseCase<TUseCase>(): MockedObject<TUseCase> {
  return {
    execute: vi.fn(),
  } as unknown as MockedObject<TUseCase>;
}

// export function buildMockUseCases(
//   overrides?: Partial<AttachmentServiceUseCases>,
// ): AttachmentServiceUseCases {
//   return {
//     attachment: {
//       createAttachment: createMockUseCase(),
//       deleteAttachment: createMockUseCase(),
//       generateDownloadUrl: createMockUseCase(),
//       getAttachment: createMockUseCase(),
//       searchAttachments: createMockUseCase(),
//       ...overrides?.attachment,
//     },
//     attachmentLink: {
//       createAttachmentLink: createMockUseCase(),
//       getAttachmentLinks: createMockUseCase(),
//       deleteAttachmentLink: createMockUseCase(),
//       ...overrides?.attachmentLink,
//     },
//     entityUseCases: {
//       getEntityAttachments: createMockUseCase(),
//       ...overrides?.entityUseCases,
//     },
//   };
// }

// export const mockUseCases = buildMockUseCases();
