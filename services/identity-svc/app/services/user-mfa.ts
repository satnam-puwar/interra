import { UserMfa } from '@domain/entities';
import type { UserMfaPayload } from '@domain/interfaces/user-mfa-service';
import type { IUserMfaRepository } from '@domain/interfaces/user-mfa-repo';
import type { IUserMfaService } from '@domain/interfaces/user-mfa-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class UserMfaService implements IUserMfaService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userMfaRepo: IUserMfaRepository,
  ) {}

  async addMfa(payload: UserMfaPayload, principal: Principal): Promise<UserMfa> {
    await this.authz.enforceOrThrow(principal, 'user-mfa:create', {
      kind: 'user-mfa',
      userId: payload.userId,
      service: SERVICE_NAME,
      uri: `user/${payload.userId}/mfa`,
    });

    const mfa = UserMfa.create(
      {
        userId: new UUID(payload.userId),
        mfaType: payload.mfaType,
        mfaValue: payload.mfaValue ?? null,
        isEnabled: payload.isEnabled ?? true,
      },
      principal.userId,
      principal.userId,
    );
    return this.userMfaRepo.save(mfa);
  }

  async getMfaByUserId(userId: string, principal: Principal): Promise<UserMfa[]> {
    await this.authz.enforceOrThrow(principal, 'user-mfa:read', {
      kind: 'user-mfa',
      userId,
      service: SERVICE_NAME,
      uri: `user/${userId}/mfa`,
    });
    return await this.userMfaRepo.getByUserId(new UUID(userId));
  }
}
