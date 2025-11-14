import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type {
  IUser2FaService,
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
  Send2FaCodeResponse,
  Activate2FaResponse,
} from '@domain/interfaces/user-2fa-service';

export class User2FaService implements IUser2FaService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly user2FaRepo: IUser2FaRepository,
  ) {}

  async send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation-code:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });
    return await this.user2FaRepo.send2FaCode(body);
  }

  async activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });
    return await this.user2FaRepo.activate2Fa(body);
  }

  async deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string> {
    await this.authz.enforceOrThrow(principal, '2fa-deactivation:delete', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });
    return await this.user2FaRepo.deactivate2Fa(body);
  }
}
