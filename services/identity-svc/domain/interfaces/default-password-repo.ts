import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';

export interface IDefaultPasswordRepository {
  get(): Promise<DefaultPasswordPolicy | null>;
  save(passwordPolicy: DefaultPasswordPolicy): Promise<DefaultPasswordPolicy>;
}
