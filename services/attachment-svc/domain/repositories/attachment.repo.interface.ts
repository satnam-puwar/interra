import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '@domain/entities/attachment.entity';
import type { PaginatedResult } from '@domain/entities/paginated-result';

export interface IAttachmentRepository {
  create(request: CreateAttachmentRequest, principal: Principal): Promise<Attachment>;
  findById(id: UUID, principal: Principal): Promise<Attachment | null>;
  findMany(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
  ): Promise<PaginatedResult<Attachment>>;
  update(id: UUID, updates: Partial<Attachment>, principal: Principal): Promise<Attachment>;
  softDelete(id: UUID, principal: Principal): Promise<void>;
  findByHash(hash: string, tenantId: UUID, principal: Principal): Promise<Attachment | null>;
}
