import type { Principal } from '@intterra/authz';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '../entities/attachment.entity';
import type { PaginatedResult } from '../entities/paginated-result';

export interface IAttachmentRepository {
  create(request: CreateAttachmentRequest, principal: Principal): Promise<Attachment>;
  findById(id: string, principal: Principal): Promise<Attachment | null>;
  findMany(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
  ): Promise<PaginatedResult<Attachment>>;
  update(id: string, updates: Partial<Attachment>, principal: Principal): Promise<Attachment>;
  softDelete(id: string, principal: Principal): Promise<void>;
  findByHash(hash: string, tenantId: string, principal: Principal): Promise<Attachment | null>;
}
