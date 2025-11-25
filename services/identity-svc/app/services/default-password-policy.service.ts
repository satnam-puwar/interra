import type {
  IDefaultPasswordPolicyService,
  UpdateDefaultPasswordPolicyPayload,
} from '@domain/interfaces/default-password-service';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import type { IAuthorizationService, Principal } from '@intterra/authz/src/authorization-service.types';
import { SERVICE_NAME } from 'service-name';
import { NotFoundError } from '@intterra/errors';

export class DefaultPasswordPolicyService implements IDefaultPasswordPolicyService {
  private readonly _defaultPasswordPolicyRepo: IDefaultPasswordRepository;
  private readonly authz: IAuthorizationService;

  constructor(defaultPasswordPolicyRepo: IDefaultPasswordRepository, authz: IAuthorizationService) {
    this._defaultPasswordPolicyRepo = defaultPasswordPolicyRepo;
    this.authz = authz;
  }

  async getDefaultPasswordPolicy(principal: Principal): Promise<DefaultPasswordPolicy | null> {
    await this.authz.enforceOrThrow(principal, 'tenant:read', {
      kind: 'tenant',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/default-password-policy`,
    });

    return this._defaultPasswordPolicyRepo.get();
  }

  async updateDefaultPasswordPolicy(
    payload: UpdateDefaultPasswordPolicyPayload,
    principal: Principal,
  ): Promise<DefaultPasswordPolicy> {
    // Enforce authorization (authentication is mandatory)
    await this.authz.enforceOrThrow(principal, 'tenant:write', {
      kind: 'tenant',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/default-password-policy`,
    });

    // Get the existing policy entity
    const policy = await this._defaultPasswordPolicyRepo.get();
    if (!policy) throw new NotFoundError('Default password policy does not exist');

    // Update the entity with the payload (entity validates invariants)
    // Note: Don't use ?? 128 for maxLength - undefined means "keep existing value"
    policy.update(
      {
        minLength: payload.minLength,
        maxLength: payload.maxLength,
        requireUppercase: payload.requireUppercase,
        requireLowercase: payload.requireLowercase,
        requireNumber: payload.requireNumber,
        requireSpecialChar: payload.requireSpecialChar,
        history: payload.history,
        maxAge: payload.maxAge,
        minAge: payload.minAge,
        requireChangeOnFirstLogin: payload.requireChangeOnFirstLogin,
      },
      principal.userId,
    );

    // Save the updated entity through the repository
    const result = await this._defaultPasswordPolicyRepo.save(policy);

    return result;
  }
}
