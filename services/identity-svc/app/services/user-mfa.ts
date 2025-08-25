import { UserMfa } from '@domain/entities';
import type { UserMfaPayload } from '@domain/interfaces/user-mfa-service';
import type { IUserMfaRepository } from '@domain/interfaces/user-mfa-repo';
import type { IUserMfaService } from '@domain/interfaces/user-mfa-service';
import { UUID } from '@intterra/shared-domain/value-objects';

export class UserMfaService implements IUserMfaService {
  constructor(private readonly userMfaRepo: IUserMfaRepository) {}

  async addMfa(payload: UserMfaPayload): Promise<UserMfa> {
    const mfa = UserMfa.create(
      {
        userId: new UUID(payload.userId),
        mfaType: payload.mfaType,
        mfaValue: payload.mfaValue ?? null,
        isEnabled: payload.isEnabled ?? true,
      },
      new UUID(payload.createdBy),
      new UUID(payload.createdBy),
    );
    return this.userMfaRepo.save(mfa);
  }

  async getMfaByUserId(userId: string): Promise<UserMfa[]> {
    return await this.userMfaRepo.getByUserId(new UUID(userId));
  }
}
