import type { PasswordPolicy, PasswordAttributes } from '@domain/entities/password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IPasswordRepository {
  save(passwordPolicy: PasswordAttributes, userId: UUID): Promise<PasswordPolicy>;
  getById(id: UUID): Promise<PasswordPolicy | null>;
  getByTenantId(tenantId: UUID): Promise<PasswordPolicy | null>;
}
