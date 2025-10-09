import type {
  CreatePasswordPolicyPayload,
  IPasswordPolicyService,
} from '@domain/interfaces/password-service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PasswordPolicy } from '@domain/entities/password-policy';
import { BadValueError } from '@intterra/errors';
import type {
  IAuthorizationService,
  Principal,
} from '@intterra/authz/src/authorization-service.types';
import { SERVICE_NAME } from 'service-name';

export class PasswordPolicyService implements IPasswordPolicyService {
  private readonly _passwordPolicyRepo: IPasswordRepository;
  private readonly authz: IAuthorizationService;
  constructor(passwordPolicyRepo: IPasswordRepository, authz: IAuthorizationService) {
    this._passwordPolicyRepo = passwordPolicyRepo;
    this.authz = authz;
  }

  async createPasswordPolicy(
    payload: CreatePasswordPolicyPayload,
    principal: Principal,
    tenantId: UUID,
  ): Promise<PasswordPolicy> {
    await this.authz.enforceOrThrow(principal, 'tenant:create', {
      kind: 'tenant',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/tenant`,
    });

    // If password policy already exists for the tenant then throw error
    const existingPolicy = await this._passwordPolicyRepo.getByTenantId(tenantId);
    if (existingPolicy) {
      throw new BadValueError(
        `Password policy already exists for tenant ${tenantId.attributes.value}`,
      );
    }
    if (payload.maxLength && payload.maxLength < payload.minLength)
      throw new BadValueError('Password maximum length should be more than minimum length');

    if (
      payload.history.enabled &&
      (payload.history.count === undefined ||
        payload.history.count === null ||
        payload.history.count < 1)
    )
      throw new BadValueError(
        'Password history count should be greater than 1 if history enforcement is enabled',
      );

    if (
      payload.maxAge.enabled &&
      (payload.maxAge.days === undefined || payload.maxAge.days === null || payload.maxAge.days < 1)
    )
      throw new BadValueError('Maximum password age must be at least 1 day when enabled');

    if (
      payload.minAge.enabled &&
      (payload.minAge.days === undefined || payload.minAge.days === null || payload.minAge.days < 1)
    )
      throw new BadValueError('Minimum password age must be at least 1 day when enabled');

    if (
      payload.maxAge.days !== undefined &&
      payload.maxAge.days !== null &&
      payload.minAge.days !== undefined &&
      payload.minAge.days !== null &&
      payload.minAge.days >= payload.maxAge.days
    )
      throw new BadValueError(
        'Maximum validity days of a password must be greater than minimum validity days',
      );

    // Set optional fields to null if their corresponding enabled flag is false
    if (!payload.history.enabled) payload.history.count = null;
    if (!payload.maxAge.enabled) payload.maxAge.days = null;
    if (!payload.minAge.enabled) payload.minAge.days = null;

    // if maxLength is not provided, set it to minLength
    payload.maxLength = payload.maxLength ?? payload.minLength;
    const result = await this._passwordPolicyRepo.save(
      {
        minLength: payload.minLength,
        maxLength: payload.maxLength,
        requireUppercase: payload.requireUppercase,
        requireLowercase: payload.requireLowercase,
        requireNumber: payload.requireNumber,
        requireSpecialChar: payload.requireSpecialChar,
        enforceHistory: payload.history.enabled,
        historyCount: payload.history.count ?? null,
        enableMaxAge: payload.maxAge.enabled,
        maxAgeDays: payload.maxAge.days ?? null,
        enableMinAge: payload.minAge.enabled,
        minAgeDays: payload.minAge.days ?? null,
        requireChangeOnFirstLogin: payload.requireChangeOnFirstLogin,
        tenantId: tenantId.attributes.value,
      },
      principal.userId,
    );
    return result;
  }

  async getPasswordPoliciesByTenantId(
    tenantId: UUID,
    principal: Principal,
  ): Promise<PasswordPolicy | null> {
    await this.authz.enforceOrThrow(principal, 'tenant:read', {
      kind: 'tenant',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/tenant`,
    });
    return this._passwordPolicyRepo.getByTenantId(tenantId);
  }
}
