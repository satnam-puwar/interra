import type { PasswordPolicy, PasswordAttributes } from '@domain/entities/password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IPasswordRepository {
  update(passwordPolicy: PasswordAttributes, userId: UUID, id: UUID): Promise<PasswordPolicy>;
  getByTenantId(tenantId: UUID): Promise<PasswordPolicy | null>;
}
