import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '@domain/entities/attachment.entity';
import type { PaginatedResult } from '@domain/entities/paginated-result';

export interface IAttachmentRepository {
  create(request: CreateAttachmentRequest): Promise<Attachment>;
  delete(id: UUID, principal: Principal, tenantId: UUID): Promise<void>;
  update(
    id: UUID,
    updates: Partial<Attachment>,
    principal: Principal,
    tenantId: UUID,
  ): Promise<Attachment>;
  findById(id: UUID, tenantId: UUID): Promise<Attachment | null>;
  findMany(criteria: AttachmentSearchCriteria): Promise<PaginatedResult<Attachment>>;
  findByHash(hash: string, tenantId: UUID): Promise<Attachment | null>;
}
