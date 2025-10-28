import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';

export interface IDefaultPasswordRepository {
  get(): Promise<DefaultPasswordPolicy>;
  save(passwordPolicy: DefaultPasswordPolicy): Promise<DefaultPasswordPolicy>;
}
