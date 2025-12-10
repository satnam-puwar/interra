import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type {
  IUser2FaService,
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
  Send2FaCodeResponse,
  Activate2FaResponse,
  UserCodeRequest,
  User2FaActivateRequest,
  User2FaDeactivateRequest,
} from '@domain/interfaces/user-2fa-service';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class User2FaService implements IUser2FaService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly user2FaRepo: IUser2FaRepository,
    private readonly userRepo: IUserRepository,
    private readonly tenantRepo: ITenantRepository,
  ) {}

  async send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation-code:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Get tenant to retrieve externalAuthId
    const tenant = await this.tenantRepo.getById(body.tenantId);
    if (tenant === null) {
      throw new NotFoundError('Tenant not found');
    }

    if (tenant.attributes.externalAuthId === null) {
      throw new NotFoundError('External Auth Tenant ID not found');
    }

    const externalAuthTenantId = new UUID(tenant.attributes.externalAuthId);

    // Handle method-specific logic in service layer
    switch (body.method) {
      case 'authenticator':
        // For authenticator method, generate TOTP secret directly
        return await this.user2FaRepo.generateTotpSecret(externalAuthTenantId);
      case 'email':
        // Get authId from user repository
        const userData = await this.userRepo.getById(body.userId);
        if (userData === null) {
          throw new NotFoundError('User not found');
        }

        const emailRequest: UserCodeRequest = {
          externalAuthTenantId: externalAuthTenantId,
          authId: userData.attributes.authId,
          method: body.method,
          email: body.email,
        };
        // Send email code through repository
        return await this.user2FaRepo.sendEmailCode(emailRequest);
    }
  }

  async activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Get tenant to retrieve externalAuthId
    const tenant = await this.tenantRepo.getById(body.tenantId);
    if (tenant === null) {
      throw new NotFoundError('Tenant not found');
    }

    if (tenant.attributes.externalAuthId === null) {
      throw new NotFoundError('External Auth Tenant ID not found');
    }

    const externalAuthTenantId = new UUID(tenant.attributes.externalAuthId);

    // Get authId from user repository
    const userData = await this.userRepo.getById(body.userId);
    if (userData === null) {
      throw new NotFoundError('User not found');
    }

    let activateRequest: User2FaActivateRequest;
    switch (body.method) {
      case 'email':
        activateRequest = {
          externalAuthTenantId: externalAuthTenantId,
          method: 'email',
          email: body.email,
          code: body.code,
          authId: userData.attributes.authId,
        };
        break;
      case 'authenticator':
        activateRequest = {
          externalAuthTenantId: externalAuthTenantId,
          method: 'authenticator',
          code: body.code,
          secret: body.secret,
          authId: userData.attributes.authId,
        };
        break;
    }

    return await this.user2FaRepo.activate2Fa(activateRequest);
  }

  async deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string> {
    await this.authz.enforceOrThrow(principal, '2fa-deactivation:delete', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Get tenant to retrieve externalAuthId
    const tenant = await this.tenantRepo.getById(body.tenantId);
    if (tenant === null) {
      throw new NotFoundError('Tenant not found');
    }

    if (tenant.attributes.externalAuthId === null) {
      throw new NotFoundError('External Auth Tenant ID not found');
    }

    const externalAuthTenantId = new UUID(tenant.attributes.externalAuthId);

    // Get authId from user repository
    const userData = await this.userRepo.getById(principal.userId);
    if (userData === null) {
      throw new NotFoundError('User not found');
    }

    const deactivateRequest: User2FaDeactivateRequest = {
      externalAuthTenantId: externalAuthTenantId,
      method: body.method,
      code: body.code,
      authId: userData.attributes.authId,
    };

    return await this.user2FaRepo.deactivate2Fa(deactivateRequest);
  }
}
