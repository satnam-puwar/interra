import type { UserMfa } from '@domain/entities/user-mfa';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IUserMfaRepository {
  save(mfa: UserMfa): Promise<UserMfa>;
  getByUserId(userId: UUID): Promise<UserMfa[]>;
}
