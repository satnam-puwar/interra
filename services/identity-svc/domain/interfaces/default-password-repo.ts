import type {
  DefaultPasswordPolicy,
  DefaultPasswordAttributes,
} from '@domain/entities/default-password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IDefaultPasswordRepository {
  get(): Promise<DefaultPasswordPolicy>;
  update(
    defaultPasswordPolicy: DefaultPasswordAttributes,
    userId: UUID,
  ): Promise<DefaultPasswordPolicy>;
}
