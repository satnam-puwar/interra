import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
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
import { BadValueError, NotFoundError } from '@intterra/errors';

export class User2FaService implements IUser2FaService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly user2FaRepo: IUser2FaRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation-code:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Handle method-specific logic in service layer
    if (body.method === 'authenticator') {
      // For authenticator method, generate TOTP secret directly
      return await this.user2FaRepo.generateTotpSecret(body.tenantId);
    }

    // Email method validations
    if (body.method === 'email') {
      if (body.userId === null || body.userId === undefined) {
        throw new BadValueError('User ID is required');
      }
      if (body.email === undefined || body.email === null || body.email.trim() === '') {
        throw new BadValueError('Email is required for email method');
      }

      // Get authId from user repository
      const userData = await this.userRepo.getById(body.userId);
      if (userData === undefined || userData === null) {
        throw new NotFoundError('User not found');
      }

      if (userData.attributes.authId === null || userData.attributes.authId === undefined) {
        throw new BadValueError('User authentication ID is missing');
      }

      const emailRequest: UserCodeRequest = {
        tenantId: body.tenantId,
        authId: userData.attributes.authId,
        method: body.method,
        email: body.email,
      };
      // Send email code through repository
      return await this.user2FaRepo.sendEmailCode(emailRequest);
    }

    throw new BadValueError('Invalid 2FA method');
  }

  async activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse> {
    await this.authz.enforceOrThrow(principal, '2fa-activation:create', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Get authId from user repository
    const userData = await this.userRepo.getById(body.userId);
    if (userData === undefined || userData === null) {
      throw new NotFoundError('User not found');
    }

    if (userData.attributes.authId === null || userData.attributes.authId === undefined) {
      throw new BadValueError('User authentication ID is missing');
    }

    const activateRequest: User2FaActivateRequest = {
      tenantId: body.tenantId,
      method: body.method,
      code: body.code,
      ...(body.method === 'email' && { email: body.email }),
      ...(body.method === 'authenticator' && { secret: body.secret }),
      authId: userData.attributes.authId,
    };

    return await this.user2FaRepo.activate2Fa(activateRequest);
  }

  async deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string> {
    await this.authz.enforceOrThrow(principal, '2fa-deactivation:delete', {
      kind: 'user-2fa',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/user/${principal.userId.attributes.value}`,
    });

    // Get authId from user repository
    const userData = await this.userRepo.getById(principal.userId);
    if (userData === undefined || userData === null) {
      throw new NotFoundError('User not found');
    }

    if (userData.attributes.authId === null || userData.attributes.authId === undefined) {
      throw new BadValueError('User authentication ID is missing');
    }

    const deactivateRequest: User2FaDeactivateRequest = {
      ...body,
      authId: userData.attributes.authId,
    };

    return await this.user2FaRepo.deactivate2Fa(deactivateRequest);
  }
}
