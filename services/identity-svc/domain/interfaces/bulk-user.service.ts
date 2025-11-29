import type { BulkUserInput, BulkUserUploadResponseDTO } from '@app/dtos/bulk-user';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IBulkUserService {
  validateBulkUsers(request: BulkUserInput[], tenantId: UUID, principal: Principal): Promise<BulkUserUploadResponseDTO>;
}
