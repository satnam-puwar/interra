# Domain Model Pattern

All domain entities in the Attachment Service (such as `Attachment` and `AttachmentLink`) now extend a generic `Entity<T>` base class. This pattern provides:

- Consistent identity and equality checks
- Built-in versioning and soft deletion support
- Type-safe entity modeling

Example:

```typescript
export class Attachment extends Entity<AttachmentProps> { /* ... */ }
export class AttachmentLink extends Entity<AttachmentLinkProps> { /* ... */ }
```

# Attachment Service Implementation Guide

This guide provides step-by-step instructions for implementing the Attachment Service based on the requirements and specifications.

## Related Documents

- [Requirements Specification](./attachment-service-requirements.md)
- [Database Schema (dbdiagram.io)](./attachment-service-database-schema.dbml)
- [API Specification](./attachment-service-api-spec.md)

## Quick Start - Database Schema Visualization

To visualize the database schema:

1. Visit [dbdiagram.io](https://dbdiagram.io/d)
2. Copy the contents of `attachment-service-database-schema.dbml`
3. Paste into the editor to see the visual schema

## Implementation Phases

### Phase 1: Core Infrastructure Setup

1. **Service Scaffolding**

   - Create service directory structure following project conventions
   - Set up TypeScript configuration and build system
   - Configure Fastify server with health endpoints

2. **Database Setup**

   - PostgreSQL database creation
   - Run initial migrations for core tables
   - Set up connection pooling and configuration

3. **Azure Blob Storage Setup**

   - Configure Azure Storage Account
   - Set up managed identity authentication
   - Create storage containers with proper access policies

4. **Basic Health Endpoints**
   - Implement `/health`, `/health/ready`, `/health/live`
   - Add basic logging and monitoring

### Phase 2: File Upload & Storage

1. **Database Layer**

   - Implement Kysely schemas and repositories
   - Add comprehensive indexing strategy
   - Set up database migrations system

2. **Azure Blob Storage Integration**

   - File upload service with multipart handling
   - Storage URI generation and management
   - SAS URL generation for downloads

3. **Core Attachment API**
   - `POST /attachments` for file uploads
   - `GET /attachments/{id}` for metadata retrieval
   - `GET /attachments/{id}/download` for download URLs
   - Input validation and error handling

### Phase 3: Entity Linking System

1. **Attachment Links**

   - Entity-attachment relationship management
   - `POST /attachments/{id}/links` for creating links
  - `GET /entities/{type}/{id}/attachments` for entity queries (returns all attachments for an entity, including download URLs with configurable expiry)
   - Link metadata handling with JSONB

2. **Bulk Operations**
   - `GET /attachments` with comprehensive filtering
   - Pagination with cursor-based approach
   - Search functionality across metadata

### Phase 4: Security & Validation

1. **File Validation**

   - File type validation and restrictions
   - File size limit enforcement
   - Content type verification
   - File signature validation

2. **Security Features**
   - Virus scanning integration
   - File hash verification for integrity
  - Secure, time-limited download URL generation (expiry configurable via environment)
   - Access logging and audit trails

### Phase 5: Advanced Features

1. **Tenant Configuration**

   - Allowed file types per tenant
   - Storage quotas and usage tracking
   - Custom validation rules

2. **Performance Optimization**
   - File processing status tracking
   - Async upload processing
   - Caching strategies for metadata

### Phase 6: Production Readiness

1. **Monitoring & Observability**

   - Comprehensive metrics and alerting
   - Storage usage analytics
   - Performance monitoring

2. **Operations & Maintenance**
   - Cleanup processes for deleted files
   - Storage lifecycle management
   - Documentation and runbooks

## Database Schema Implementation

### Core Tables Creation Order

1. `schema_migrations` - Migration tracking
2. `attachments` - Main attachment metadata
3. `attachment_links` - Entity-attachment relationships
4. `allowed_file_types` - Tenant file type configuration
5. `file_processing_status` - Upload tracking
6. `storage_usage` - Usage analytics
7. `attachment_access_logs` - Audit trail
8. `file_validation_rules` - Security configuration

### Key Database Features

#### Partitioning Strategy

```sql
-- Create parent table for large tenants
CREATE TABLE attachments_parent (LIKE attachments INCLUDING ALL);

-- Create tenant-based partitions (example)
CREATE TABLE attachments_tenant_123 PARTITION OF attachments_parent
FOR VALUES IN ('123e4567-e89b-12d3-a456-426614174000');

-- Set up automatic partition creation for new tenants
-- (Custom implementation based on tenant onboarding)
```

#### Essential Indexes

```sql
-- Multi-dimensional query indexes
CREATE INDEX CONCURRENTLY idx_attachments_tenant_date
ON attachments (tenant_id, created_at DESC);

CREATE INDEX CONCURRENTLY idx_attachments_tenant_deleted
ON attachments (tenant_id, deleted) WHERE deleted = false;

-- File integrity and deduplication
CREATE INDEX CONCURRENTLY idx_attachments_file_hash
ON attachments (file_hash);

-- Content type filtering
CREATE INDEX CONCURRENTLY idx_attachments_content_type
ON attachments (content_type);

-- Entity relationship lookups
CREATE INDEX CONCURRENTLY idx_attachment_links_tenant_entity
ON attachment_links (tenant_id, entity_type, entity_id) WHERE deleted = false;

CREATE INDEX CONCURRENTLY idx_attachment_links_attachment_deleted
ON attachment_links (attachment_id, deleted);

-- Audit and access tracking
CREATE INDEX CONCURRENTLY idx_attachment_access_tenant_date
ON attachment_access_logs (tenant_id, accessed_at DESC);

CREATE INDEX CONCURRENTLY idx_attachment_access_attachment_date
ON attachment_access_logs (attachment_id, accessed_at DESC);

-- JSONB indexes for metadata queries (add as needed)
CREATE INDEX CONCURRENTLY idx_attachment_links_metadata_gin
ON attachment_links USING GIN (metadata) WHERE metadata IS NOT NULL;
```

## Service Architecture

### Directory Structure

```
services/attachment-svc/
├── package.json
├── tsconfig.json
├── Dockerfile
├── Dockerfile.migrations
├── main.ts
├── di.ts
├── service-name.ts
├── adapters/
│   ├── http/
│   │   ├── server.ts
│   │   ├── server.spec.ts
│   │   ├── routes/
│   │   │   ├── attachments.route.ts
│   │   │   ├── attachments.route.spec.ts
│   │   │   ├── entity-attachments.route.ts
│   │   │   ├── entity-attachments.route.spec.ts
│   │   │   ├── health.route.ts
│   │   │   └── health.route.spec.ts
│   │   ├── middleware/
│   │   │   ├── authorization.middleware.ts
│   │   │   ├── authorization.middleware.spec.ts
│   │   │   ├── file-upload.middleware.ts
│   │   │   └── file-upload.middleware.spec.ts
│   │   └── schemas/
│   │       ├── attachments.dto.ts
│   │       ├── attachments.dto.spec.ts
│   │       ├── entity-links.dto.ts
│   │       └── entity-links.dto.spec.ts
│   └── storage/
│       ├── azure-blob-client.ts
│       ├── azure-blob-client.spec.ts
│       └── storage-handlers/
│           ├── upload-handler.ts
│           ├── upload-handler.spec.ts
│           ├── download-handler.ts
│           └── download-handler.spec.ts
├── app/
│   ├── use-cases/
│   │   ├── create-attachment.service.ts
│   │   ├── create-attachment.service.spec.ts
│   │   ├── get-attachment.service.ts
│   │   ├── get-attachment.service.spec.ts
│   │   ├── delete-attachment.service.ts
│   │   ├── delete-attachment.service.spec.ts
│   │   ├── create-attachment-link.service.ts
│   │   ├── create-attachment-link.service.spec.ts
│   │   ├── get-entity-attachments.service.ts
│   │   ├── get-entity-attachments.service.spec.ts
│   │   └── search-attachments.service.ts
│   │   └── search-attachments.service.spec.ts
│   └── services/
│       ├── attachment.service.ts
│       ├── attachment.service.spec.ts
│       ├── attachment-link.service.ts
│       ├── attachment-link.service.spec.ts
│       ├── file-validation.service.ts
│       ├── file-validation.service.spec.ts
│       ├── storage-usage.service.ts
│       └── storage-usage.service.spec.ts
├── domain/
│   ├── entities/
│   │   ├── attachment.entity.ts
│   │   ├── attachment.entity.spec.ts
│   │   ├── attachment-link.entity.ts
│   │   ├── attachment-link.entity.spec.ts
│   │   ├── file-processing-status.entity.ts
│   │   └── file-processing-status.entity.spec.ts
│   ├── value-objects/
│   │   ├── file-metadata.ts
│   │   ├── file-metadata.spec.ts
│   │   ├── storage-uri.ts
│   │   └── storage-uri.spec.ts
│   └── repositories/
│       ├── attachment.repo.ts
│       ├── attachment-link.repo.ts
│       └── file-processing-status.repo.ts
├── infrastructure/
│   ├── database/
│   │   ├── database.ts
│   │   ├── database.spec.ts
│   │   ├── migrations/
│   │   └── schemas/
│   │       ├── attachments-table.ts
│   │       ├── attachment-links-table.ts
│   │       ├── file-processing-status-table.ts
│   │       ├── allowed-file-types-table.ts
│   │       ├── storage-usage-table.ts
│   │       ├── attachment-access-logs-table.ts
│   │       └── file-validation-rules-table.ts
│   ├── storage/
│   │   ├── azure-blob-storage.ts
│   │   ├── azure-blob-storage.spec.ts
│   │   ├── sas-url-generator.ts
│   │   └── sas-url-generator.spec.ts
│   ├── authorization/
│   │   ├── authorization-client.ts
│   │   ├── authorization-client.spec.ts
│   │   ├── resource-factory.ts
│   │   └── resource-factory.spec.ts
│   ├── validation/
│   │   ├── file-validator.ts
│   │   ├── file-validator.spec.ts
│   │   ├── virus-scanner.ts
│   │   └── virus-scanner.spec.ts
│   └── repositories/
│       ├── kysely-attachment.repo.ts
│       ├── kysely-attachment.repo.spec.ts
│       ├── kysely-attachment-link.repo.ts
│       ├── kysely-attachment-link.repo.spec.ts
│       ├── kysely-file-processing-status.repo.ts
│       └── kysely-file-processing-status.repo.spec.ts
└── tests/
    ├── integration/
    │   ├── api.integration.spec.ts
    │   ├── storage.integration.spec.ts
    │   └── database.integration.spec.ts
    └── fixtures/
        ├── attachments.fixtures.ts
        ├── files.fixtures.ts
        └── principals.fixtures.ts
```

### Key Implementation Files

#### Azure Blob Storage Client (`infrastructure/storage/azure-blob-storage.ts`)

```typescript
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
} from '@azure/storage-blob';
import { DefaultAzureCredential } from '@azure/identity';

export interface UploadResult {
  storageUri: string;
  contentMd5: string;
  eTag: string;
}

export interface DownloadUrlOptions {
  expiresInSeconds: number;
  permissions: 'read' | 'read-write';
}

export class AzureBlobStorageClient implements IStorageClient {
  private blobServiceClient: BlobServiceClient;
  private containerName: string;

  constructor() {
    const credential = new DefaultAzureCredential();
    this.blobServiceClient = new BlobServiceClient(
      `https://${process.env.AZURE_STORAGE_ACCOUNT_NAME}.blob.core.windows.net`,
      credential,
    );
    this.containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'attachments';
  }

  async uploadFile(
    tenantId: string,
    attachmentId: string,
    fileName: string,
    fileBuffer: Buffer,
    contentType: string,
  ): Promise<UploadResult> {
    const blobName = this.generateBlobName(tenantId, attachmentId, fileName);
    const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);

    const uploadResponse = await blockBlobClient.upload(fileBuffer, fileBuffer.length, {
      blobHTTPHeaders: {
        blobContentType: contentType,
        blobContentMD5: await this.calculateMD5(fileBuffer),
      },
      metadata: {
        tenantId,
        attachmentId,
        originalFileName: fileName,
      },
    });

    return {
      storageUri: blockBlobClient.url,
      contentMd5: uploadResponse.contentMD5 || '',
      eTag: uploadResponse.etag || '',
    };
  }

  async generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string> {
    const blobClient = new BlobClient(storageUri, new DefaultAzureCredential());

    const permissions = new BlobSASPermissions();
    permissions.read = true;
    if (options.permissions === 'read-write') {
      permissions.write = true;
    }

    const expiresOn = new Date();
    expiresOn.setSeconds(expiresOn.getSeconds() + options.expiresInSeconds);

    const sasOptions = {
      containerName: this.containerName,
      blobName: blobClient.name,
      permissions,
      expiresOn,
    };

    const sasToken = generateBlobSASQueryParameters(
      sasOptions,
      this.blobServiceClient.credential as StorageSharedKeyCredential,
    ).toString();

    return `${storageUri}?${sasToken}`;
  }

  async deleteFile(storageUri: string): Promise<void> {
    const blobClient = new BlobClient(storageUri, new DefaultAzureCredential());
    await blobClient.delete();
  }

  private generateBlobName(tenantId: string, attachmentId: string, fileName: string): string {
    const sanitizedFileName = this.sanitizeFilename(fileName);
    return `${tenantId}/${attachmentId}/${sanitizedFileName}`;
  }

  private sanitizeFilename(filename: string): string {
    // Remove or replace characters that aren't valid in blob names
    // Azure blob names can't contain: \ / : * ? " < > |
    return filename
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .toLowerCase();
  }

  private async calculateMD5(buffer: Buffer): Promise<Uint8Array> {
    const crypto = await import('crypto');
    const hash = crypto.createHash('md5');
    hash.update(buffer);
    return hash.digest();
  }
}
```

#### Authorization Integration (`infrastructure/authorization/authorization-client.ts`)

```typescript
import { IAuthorizationService, Principal, Resource } from '@intterra/authz';

export class AttachmentAuthorizationClient {
  constructor(private authService: IAuthorizationService) {}

  async enforceAttachmentCreate(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'attachment',
      tenant: targetTenant,
      service: 'attachment-svc',
    };

    await this.authService.enforceOrThrow(principal, 'attachment:create', resource, 'fine');
  }

  async enforceAttachmentRead(
    principal: Principal,
    attachmentId?: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId,
      tenant: targetTenant,
      service: 'attachment-svc',
    };

    await this.authService.enforceOrThrow(principal, 'attachment:read', resource, 'fine');
  }

  async enforceAttachmentDelete(
    principal: Principal,
    attachmentId: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId,
      tenant: targetTenant,
      service: 'attachment-svc',
    };

    await this.authService.enforceOrThrow(principal, 'attachment:delete', resource, 'fine');
  }

  async enforceAttachmentLinkCreate(
    principal: Principal,
    entityType: string,
    entityId: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: targetTenant,
      service: 'attachment-svc',
    };

    await this.authService.enforceOrThrow(principal, 'attachment-link:create', resource, 'fine');
  }

  async enforceEntityAttachmentsRead(
    principal: Principal,
    entityType: string,
    entityId: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: targetTenant,
      service: 'attachment-svc',
    };

    await this.authService.enforceOrThrow(principal, 'attachment-link:read', resource, 'fine');
  }
}
```

#### File Upload Middleware (`adapters/http/middleware/file-upload.middleware.ts`)

```typescript
import { FastifyRequest, FastifyReply } from 'fastify';
import { FileValidationService } from '../../../infrastructure/validation/file-validator';

export interface FileUploadRequest extends FastifyRequest {
  file?: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
  };
}

export async function fileUploadMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    const data = await request.file();

    if (!data) {
      reply.code(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'File is required' },
      });
      return;
    }

    const buffer = await data.toBuffer();

    (request as FileUploadRequest).file = {
      buffer,
      filename: data.filename,
      mimetype: data.mimetype,
      size: buffer.length,
    };

    // Validate file before proceeding
    const validationService = new FileValidationService();
    await validationService.validateFile({
      buffer,
      filename: data.filename,
      mimetype: data.mimetype,
      size: buffer.length,
    });
  } catch (error) {
    reply.code(400).send({
      success: false,
      error: {
        code: 'FILE_VALIDATION_ERROR',
        message: error instanceof Error ? error.message : 'File validation failed',
      },
    });
  }
}
```

#### Attachment Entity (`domain/entities/attachment.entity.ts`)

```typescript
export interface Attachment {
  id: string;
  tenantId: string;
  storageUri: string;
  fileName: string;
  fileDescription?: string;
  fileSize: number;
  fileHash: string;
  contentType: string;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  version: number;
  isDeleted: boolean;
}

export interface AttachmentLink {
  id: string;
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  version: number;
  isDeleted: boolean;
}

export interface CreateAttachmentRequest {
  tenantId: string;
  fileName: string;
  fileDescription?: string;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: string;
  entityType?: string;
  entityId?: string;
  linkMetadata?: Record<string, unknown>;
}

export interface CreateAttachmentLinkRequest {
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdBy: string;
}

export interface AttachmentSearchCriteria {
  tenantId: string;
  entityType?: string;
  entityId?: string;
  contentType?: string;
  fromDate?: Date;
  toDate?: Date;
  includeDeleted?: boolean;
  limit: number;
  cursor?: string;
  sortOrder: 'asc' | 'desc';
}
```

#### Attachment Repository Interface (`domain/repositories/attachment.repo.ts`)

```typescript
import { Principal } from '@intterra/authz';

export interface AttachmentRepository {
  create(request: CreateAttachmentRequest, principal: Principal): Promise<Attachment>;
  findById(id: string, principal: Principal): Promise<Attachment | null>;
  findMany(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
  ): Promise<PaginatedResult<Attachment>>;
  update(id: string, updates: Partial<Attachment>, principal: Principal): Promise<Attachment>;
  delete(id: string, principal: Principal): Promise<void>;
  findByHash(hash: string, tenantId: string, principal: Principal): Promise<Attachment | null>;
}

export interface AttachmentLinkRepository {
  create(request: CreateAttachmentLinkRequest, principal: Principal): Promise<AttachmentLink>;
  findById(id: string, principal: Principal): Promise<AttachmentLink | null>;
  findByEntity(
    entityType: string,
    entityId: string,
    tenantId: string,
    principal: Principal,
  ): Promise<AttachmentLink[]>;
  findByAttachment(attachmentId: string, principal: Principal): Promise<AttachmentLink[]>;
  delete(id: string, principal: Principal): Promise<void>;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor?: string;
    totalCount?: number;
  };
}
```

#### Attachment Service with Authorization (`app/services/attachment.service.ts`)

```typescript
import { IAuthorizationService, Principal } from '@intterra/authz';
import { AttachmentRepository } from '../../domain/repositories/attachment.repo';
import { AttachmentAuthorizationClient } from '../../infrastructure/authorization/authorization-client';
import { IStorageClient } from '@domain/interfaces';
import { FileValidationService } from '../../infrastructure/validation/file-validator';

export class AttachmentService {
  constructor(
    private attachmentRepository: AttachmentRepository,
    private authorizationClient: AttachmentAuthorizationClient,
    private storageClient: IStorageClient,
    private fileValidationService: FileValidationService,
  ) {}

  async createAttachment(
    request: CreateAttachmentRequest,
    principal: Principal,
    tenantId?: string,
  ): Promise<{ attachment: Attachment; link?: AttachmentLink }> {
    const targetTenant = tenantId || principal.tenantId;

    // Enforce authorization
    await this.authorizationClient.enforceAttachmentCreate(principal, targetTenant);

    // Check for existing file by hash
    const fileHash = await this.calculateFileHash(request.fileBuffer);
    const existingAttachment = await this.attachmentRepository.findByHash(
      fileHash,
      targetTenant,
      principal,
    );

    if (existingAttachment && !request.entityType) {
      // Return existing attachment if no entity link needed
      return { attachment: existingAttachment };
    }

    let attachment: Attachment;

    if (existingAttachment) {
      attachment = existingAttachment;
    } else {
      // Validate file
      await this.fileValidationService.validateFile({
        buffer: request.fileBuffer,
        filename: request.fileName,
        mimetype: request.contentType,
        size: request.fileBuffer.length,
      });

      // Upload to storage
      const attachmentId = this.generateAttachmentId();
      const uploadResult = await this.storageClient.uploadFile(
        targetTenant,
        attachmentId,
        request.fileName,
        request.fileBuffer,
        request.contentType,
      );

      // Create attachment record
      attachment = await this.attachmentRepository.create(
        {
          ...request,
          tenantId: targetTenant,
          storageUri: uploadResult.storageUri,
          fileHash,
        },
        principal,
      );
    }

    // Create entity link if requested
    let link: AttachmentLink | undefined;
    if (request.entityType && request.entityId) {
      await this.authorizationClient.enforceAttachmentLinkCreate(
        principal,
        request.entityType,
        request.entityId,
        targetTenant,
      );

      link = await this.attachmentLinkRepository.create(
        {
          tenantId: targetTenant,
          attachmentId: attachment.id,
          entityType: request.entityType,
          entityId: request.entityId,
          metadata: request.linkMetadata,
          createdBy: principal.userId,
        },
        principal,
      );
    }

    return { attachment, link };
  }

  async getAttachment(
    id: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<Attachment | null> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAttachmentRead(principal, id, targetTenant);

    return await this.attachmentRepository.findById(id, principal);
  }

  async generateDownloadUrl(
    id: string,
    expiresInSeconds: number,
    principal: Principal,
    tenantId?: string,
  ): Promise<{ downloadUrl: string; expiresAt: Date; attachment: Attachment }> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAttachmentRead(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', id);
    }

    const downloadUrl = await this.storageClient.generateDownloadUrl(attachment.storageUri, {
      expiresInSeconds,
      permissions: 'read',
    });

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + expiresInSeconds);

    // Log access for audit
    await this.logAttachmentAccess(attachment.id, principal.userId, 'download', targetTenant);

    return { downloadUrl, expiresAt, attachment };
  }

  async deleteAttachment(id: string, principal: Principal, tenantId?: string): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAttachmentDelete(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', id);
    }

    // Check for active links
    const activeLinks = await this.attachmentLinkRepository.findByAttachment(id, principal);
    if (activeLinks.length > 0) {
      throw new BadValueError('Cannot delete attachment with active entity links');
    }

    // Soft delete attachment
    await this.attachmentRepository.delete(id, principal);

    // Schedule physical file deletion (implement as background job)
    await this.scheduleFileCleanup(attachment.storageUri);

    // Log access for audit
    await this.logAttachmentAccess(id, principal.userId, 'delete', targetTenant);
  }

  async searchAttachments(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
    tenantId?: string,
  ): Promise<PaginatedResult<Attachment>> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAttachmentRead(principal, undefined, targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.attachmentRepository.findMany(tenantScopedCriteria, principal);
  }

  private async calculateFileHash(buffer: Buffer): Promise<string> {
    const crypto = await import('crypto');
    const hash = crypto.createHash('sha256');
    hash.update(buffer);
    return `sha256:${hash.digest('hex')}`;
  }

  private generateAttachmentId(): string {
    return crypto.randomUUID();
  }

  private async logAttachmentAccess(
    attachmentId: string,
    userId: string,
    accessType: string,
    tenantId: string,
  ): Promise<void> {
    // Implement access logging
    // This could be async to avoid blocking the main operation
  }

  private async scheduleFileCleanup(storageUri: string): Promise<void> {
    // Implement background job scheduling for file cleanup
    // Could use a job queue or scheduled task
  }
}
```

#### Entity Attachments Service (`app/services/attachment-link.service.ts`)

```typescript
export class AttachmentLinkService {
  constructor(
    private attachmentRepository: AttachmentRepository,
    private attachmentLinkRepository: AttachmentLinkRepository,
    private authorizationClient: AttachmentAuthorizationClient,
  ) {}

  async createAttachmentLink(
    request: CreateAttachmentLinkRequest,
    principal: Principal,
    tenantId?: string,
  ): Promise<AttachmentLink> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAttachmentLinkCreate(
      principal,
      request.entityType,
      request.entityId,
      targetTenant,
    );

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(request.attachmentId, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', request.attachmentId);
    }

    const linkRequest = {
      ...request,
      tenantId: targetTenant,
    };

    return await this.attachmentLinkRepository.create(linkRequest, principal);
  }

  async getEntityAttachments(
    entityType: string,
    entityId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<Array<{ attachment: Attachment; link: AttachmentLink }>> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceEntityAttachmentsRead(
      principal,
      entityType,
      entityId,
      targetTenant,
    );

    const links = await this.attachmentLinkRepository.findByEntity(
      entityType,
      entityId,
      targetTenant,
      principal,
    );

    const results = await Promise.all(
      links.map(async link => {
        const attachment = await this.attachmentRepository.findById(link.attachmentId, principal);
        return { attachment: attachment!, link };
      }),
    );

    return results.filter(result => result.attachment !== null);
  }

  async removeAttachmentLink(
    attachmentId: string,
    linkId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;

    const link = await this.attachmentLinkRepository.findById(linkId, principal);
    if (!link || link.attachmentId !== attachmentId) {
      throw new NotFoundError('AttachmentLink', linkId);
    }

    await this.authorizationClient.enforceAttachmentLinkCreate(
      principal,
      link.entityType,
      link.entityId,
      targetTenant,
    );

    await this.attachmentLinkRepository.delete(linkId, principal);
  }
}
```

## File Validation Implementation

#### File Validation Service (`infrastructure/validation/file-validator.ts`)

The `FileValidationService` now supports configuration of allowed file types and file extensions via environment variables. This enables both global and per-tenant restrictions for file uploads.

**Configuration Options:**

- `ALLOWED_FILE_TYPES`: Comma-separated list of allowed MIME types (e.g. `application/pdf,image/jpeg,image/png`)
- `ALLOWED_FILE_EXTENSIONS`: Comma-separated list of allowed file extensions (e.g. `pdf,jpg,png`)

These can be set in the environment and are parsed by the service at startup. The configuration is passed to the `FileValidationService` constructor:

```typescript
import { FileValidationService } from './file-validator';

const validationService = new FileValidationService({
  allowedFileTypes: process.env.ALLOWED_FILE_TYPES?.split(',') ?? undefined,
  allowedFileExtensions: process.env.ALLOWED_FILE_EXTENSIONS?.split(',') ?? undefined,
});
```

**Validation Logic:**

- The service checks both the file's MIME type and its extension against the allowed lists.
- If either the type or extension is not allowed, validation fails and a `BadValueError` is thrown.

**Example:**

```typescript
await validationService.validateFile({
  buffer: fileBuffer,
  filename: 'report.pdf',
  mimetype: 'application/pdf',
  size: fileBuffer.length,
});
```

**Error Handling:**

- If the file type or extension is not allowed, the error message will include both the rejected value and the allowed lists for clarity.

**Legacy Note:**

- The previous implementation using `AllowedFileTypesRepository` for tenant-specific config is still supported for multi-tenant scenarios, but the environment-driven config is now preferred for global settings.
      throw new BadValueError('File failed virus scan');
    }
  }

  private async getMaxFileSize(contentType: string, tenantId?: string): Promise<number> {
    if (tenantId) {
      const allowedType = await this.allowedFileTypesRepo.findByTenantAndType(
        tenantId,
        contentType,
      );
      if (allowedType) {
        return allowedType.maxFileSize;
      }
    }

    // Default size limit: 100MB
    return 104857600;
  }

  private async isFileTypeAllowed(contentType: string, tenantId?: string): Promise<boolean> {
    if (tenantId) {
      const allowedType = await this.allowedFileTypesRepo.findByTenantAndType(
        tenantId,
        contentType,
      );
      return allowedType?.isActive ?? false;
    }

    // Default allowed types
    const defaultAllowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/gif',
      'text/plain',
      'application/json',
    ];

    return defaultAllowedTypes.includes(contentType);
  }

  private async performVirusScan(buffer: Buffer): Promise<boolean> {
    // Implement actual virus scanning
    // For now, return true (clean)
    return true;
  }
}
```

## API Implementation

### Attachment Link Deletion

**Endpoint:** `DELETE /attachments/{attachment_id}/links/{link_id}`

Removes a link between an attachment and an entity. If this is the last link, the attachment will also be deleted.

**Behavior:**
- Removes the specified link.
- If this was the last link for the attachment, the attachment itself is also deleted.

### Entity Attachment Retrieval

**Endpoint:** `GET /entities/{type}/{id}/attachments`

Returns all attachments linked to a given entity, including:
- Attachment metadata
- Link information
- Download object with time-limited URL and expiry timestamp

**Download Expiry:**
- Default expiry is set via `DEFAULT_DOWNLOAD_URL_EXPIRY` (default: 3600 seconds)
- Maximum expiry is set via `MAX_DOWNLOAD_URL_EXPIRY` (default: 86400 seconds)
- Clients may request a custom expiry using the `expires_in` query parameter

**Note**: The attachment service uses the existing `tenantResolutionMiddleware` from `@intterra/http/middleware/tenants/tenant-resolution.middleware` rather than implementing its own tenant resolution logic. This middleware decorates the `FastifyRequest` with `resolvedTenantId` as a `UUID` value object.

**Authorization**: The routes use the platform's auth plugin configuration with `config.auth.requires` to automatically handle authorization checks before reaching the route handlers. This eliminates the need for manual authorization calls within the handlers.

#### Attachment Routes (`adapters/http/routes/attachments.route.ts`)

```typescript
import { FastifyInstance } from 'fastify';
import { tenantResolutionMiddleware } from '@intterra/http/middleware/tenants/tenant-resolution.middleware';
import { FileUploadRequest } from '../middleware/file-upload.middleware';
import { AttachmentAuthorizationClient } from '../../infrastructure/authorization/authorization-client';
import type { Resource } from '@intterra/authz';
import { describeResource } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';

// Note: tenantResolutionMiddleware decorates FastifyRequest with:
// - resolvedTenantId: UUID value object from @intterra/shared-domain
// - principal: Principal from authentication middleware

export async function attachmentRoutes(
  fastify: FastifyInstance,
  options: {
    attachmentService: AttachmentService;
    attachmentLinkService: AttachmentLinkService;
    authClient: AttachmentAuthorizationClient;
  },
): Promise<void> {
  // POST /attachments
  fastify.post(
    '/attachments',
    {
      preHandler: [tenantResolutionMiddleware, fileUploadMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        consumes: ['multipart/form-data'],
        response: {
          201: CreateAttachmentResponseSchema,
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'attachment:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'attachment', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const fileRequest = request as FastifyRequest & FileUploadRequest;

      if (!fileRequest.file) {
        reply.code(400);
        return { success: false, error: { code: 'VALIDATION_ERROR', message: 'File is required' } };
      }

      const result = await options.attachmentService.createAttachment(
        {
          tenantId: request.resolvedTenantId,
          fileName: fileRequest.file.filename,
          fileDescription: request.body?.file_description,
          fileBuffer: fileRequest.file.buffer,
          contentType: fileRequest.file.mimetype,
          createdBy: request.principal.userId,
          entityType: request.body?.entity_type,
          entityId: request.body?.entity_id,
          linkMetadata: request.body?.link_metadata
            ? JSON.parse(request.body.link_metadata)
            : undefined,
        },
        request.principal,
        request.resolvedTenantId,
      );

      reply.code(201);
      return { success: true, data: result };
    },
  );

  // GET /attachments/:id
  fastify.get(
    '/attachments/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: AttachmentResponseSchema,
          404: ErrorResponseSchema,
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'attachment:read',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'attachment', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const attachment = await options.attachmentService.getAttachment(
        request.params.id,
        request.principal,
        request.resolvedTenantId,
      );

      if (!attachment) {
        reply.code(404);
        return { success: false, error: { code: 'NOT_FOUND', message: 'Attachment not found' } };
      }

      return { success: true, data: attachment };
    },
  );

  // GET /attachments/:id/download
  fastify.get(
    '/attachments/:id/download',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        querystring: Type.Object({
          expires_in: Type.Optional(Type.Integer({ minimum: 60, maximum: 3600 })),
        }),
        response: {
          200: DownloadUrlResponseSchema,
          404: ErrorResponseSchema,
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'attachment:read',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'attachment', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const expiresIn = request.query?.expires_in || 3600;

      const result = await options.attachmentService.generateDownloadUrl(
        request.params.id,
        expiresIn,
        request.principal,
        request.resolvedTenantId,
      );

      return {
        success: true,
        data: {
          download_url: result.downloadUrl,
          expires_at: result.expiresAt.toISOString(),
          file_name: result.attachment.fileName,
          file_size: result.attachment.fileSize,
          content_type: result.attachment.contentType,
        },
      };
    },
  );

  // DELETE /attachments/:id
  fastify.delete(
    '/attachments/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          204: { type: 'null' },
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'attachment:delete',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'attachment', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      await options.attachmentService.deleteAttachment(
        request.params.id,
        request.principal,
        request.resolvedTenantId,
      );

      reply.code(204).send();
    },
  );

  // GET /attachments (search)
  fastify.get(
    '/attachments',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        querystring: AttachmentSearchQuerySchema,
        response: {
          200: AttachmentListResponseSchema,
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'attachment:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'attachment', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const criteria = mapQueryToCriteria(request.query, request.resolvedTenantId);

      const result = await options.attachmentService.searchAttachments(
        criteria,
        request.principal,
        request.resolvedTenantId,
      );

      return { success: true, data: result.data, pagination: result.pagination };
    },
  );
}
```

## Testing Strategy

### Co-located Testing Approach

All test files are placed next to the modules they test using `.spec.ts` suffix:

#### Unit Tests (Co-located)

```typescript
// app/services/attachment.service.spec.ts
import { AttachmentService } from './attachment.service';
import { createMockPrincipal } from '../../tests/fixtures/principals.fixtures';

describe('AttachmentService', () => {
  let service: AttachmentService;
  let mockAuthClient: jest.Mocked<AttachmentAuthorizationClient>;
  let mockStorageClient: jest.Mocked<IStorageClient>;

  beforeEach(() => {
    mockAuthClient = createMockAuthorizationClient();
    mockStorageClient = createMockStorageClient();
    service = new AttachmentService(
      mockRepository,
      mockAuthClient,
      mockStorageClient,
      mockValidationService,
    );
  });

  it('should enforce authorization before creating attachment', async () => {
    const principal = createMockPrincipal();
    const file = createMockFile();

    await service.createAttachment(file, principal);

    expect(mockAuthClient.enforceAttachmentCreate).toHaveBeenCalledWith(principal);
  });

  it('should detect duplicate files by hash', async () => {
    const principal = createMockPrincipal();
    const file = createMockFile();
    const existingAttachment = createMockAttachment();

    mockRepository.findByHash.mockResolvedValue(existingAttachment);

    const result = await service.createAttachment(file, principal);

    expect(result.attachment).toBe(existingAttachment);
    expect(mockStorageClient.uploadFile).not.toHaveBeenCalled();
  });
});

// infrastructure/storage/azure-blob-storage.spec.ts
import { AzureBlobStorageClient } from './azure-blob-storage';

describe('AzureBlobStorageClient', () => {
  let client: AzureBlobStorageClient;

  beforeEach(() => {
    client = new AzureBlobStorageClient();
  });

  it('should generate correct blob path', () => {
    const path = client.generateBlobName(
      '123e4567-e89b-12d3-a456-426614174000',
      '789abcde-f012-3456-7890-123456789abc',
      'report.pdf',
    );

    expect(path).toBe(
      '123e4567-e89b-12d3-a456-426614174000/789abcde-f012-3456-7890-123456789abc/report.pdf',
    );
  });

  it('should sanitize filename for blob storage', () => {
    const sanitized = client.sanitizeFilename('My Report: Version 2.pdf');
    expect(sanitized).toBe('my_report__version_2.pdf');
  });

  it('should generate SAS URL with correct permissions', async () => {
    const storageUri = 'https://storage.blob.core.windows.net/container/file.pdf';

    const downloadUrl = await client.generateDownloadUrl(storageUri, {
      expiresInSeconds: 3600,
      permissions: 'read',
    });

    expect(downloadUrl).toContain('sig=');
    expect(downloadUrl).toContain('sp=r'); // read permission
  });
});
```

#### Integration Tests

```typescript
// tests/integration/api.integration.spec.ts
import { buildTestServer } from '../fixtures/server.fixtures';
import { createTestFile } from '../fixtures/files.fixtures';

describe('Attachment API Integration', () => {
  let server: FastifyInstance;
  let authToken: string;

  beforeEach(async () => {
    server = await buildTestServer();
    authToken = generateTestJWT(createMockPrincipal());
  });

  describe('POST /attachments', () => {
    it('should upload file and create attachment', async () => {
      const file = createTestFile('test.pdf', 'application/pdf');

      const response = await server.inject({
        method: 'POST',
        url: '/attachments',
        headers: {
          authorization: `Bearer ${authToken}`,
          'content-type': 'multipart/form-data; boundary=----formdata-boundary',
        },
        payload: createMultipartPayload(file),
      });

      expect(response.statusCode).toBe(201);
      expect(response.json().success).toBe(true);
      expect(response.json().data.attachment.file_name).toBe('test.pdf');
    });

    it('should reject unauthorized requests', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/attachments',
        payload: createMultipartPayload(createTestFile()),
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('GET /entities/:type/:id/attachments', () => {
    it('should return entity attachments', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/entities/IncidentReport/incident-123/attachments',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().success).toBe(true);
    });
  });
});
```

### Test Fixtures and Utilities

```typescript
// tests/fixtures/files.fixtures.ts
export function createTestFile(
  filename = 'test.pdf',
  contentType = 'application/pdf',
  size = 1024,
): Buffer {
  return Buffer.alloc(size, 'test file content');
}

export function createMockAttachment(overrides?: Partial<AttachmentAttributes>): Attachment {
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
    },
  );
}

// tests/fixtures/storage.fixtures.ts
export function createMockStorageClient(): jest.Mocked<IStorageClient> {
  return {
    uploadFile: jest.fn().mockResolvedValue({
      storageUri: 'https://storage.blob.core.windows.net/container/test.pdf',
      contentMd5: 'abcd1234',
      eTag: 'etag123',
    }),
    generateDownloadUrl: jest
      .fn()
      .mockResolvedValue('https://storage.blob.core.windows.net/container/test.pdf?sig=signature'),
    deleteFile: jest.fn().mockResolvedValue(undefined),
  } as jest.Mocked<IStorageClient>;
}
```

## Production Considerations

### Performance Optimization

- Implement file deduplication by hash
- Use background jobs for virus scanning
- Cache file metadata for frequently accessed files
- Implement connection pooling for database operations
- Use Azure CDN for file downloads

### Security Best Practices

- Validate file signatures against content type
- Implement comprehensive virus scanning
- Use time-limited SAS URLs for downloads
- Log all file access for audit trail
- Implement rate limiting for uploads

### Monitoring & Alerting

- Track storage usage per tenant
- Monitor file upload success/failure rates
- Alert on unusual file access patterns
- Monitor Azure Blob Storage costs
- Track API performance metrics

### Disaster Recovery

- Azure Blob Storage geo-redundancy
- Database backup and restore procedures
- File metadata consistency checks
- Recovery procedures documentation

This implementation guide provides a comprehensive foundation for building the Attachment Service with enterprise-grade security, performance, and scalability features. The service integrates seamlessly with the existing platform architecture while providing robust file management capabilities.
