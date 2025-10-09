import type { PasswordPolicy, PasswordAttributes } from '@domain/entities/password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IPasswordRepository {
  save(passwordPolicy: PasswordAttributes, userId: UUID, id: UUID): Promise<PasswordPolicy>;
  getByTenantId(tenantId: UUID, userId: UUID): Promise<PasswordPolicy | null>;
}
