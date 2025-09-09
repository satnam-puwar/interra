import type { PasswordPolicy, PasswordAttributes } from '@domain/entities/password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IPasswordRepository {
  save(passwordPolicy: PasswordAttributes, userId: UUID): Promise<PasswordPolicy>;
  getByTenantId(tenantId: UUID): Promise<PasswordPolicy | null>;
  // Will be sent in the next PR
  // getById(id: UUID): Promise<PasswordPolicy | null>;
}
