import type {
  UpdatePasswordPolicyPayload,
  IPasswordPolicyService,
} from '@domain/interfaces/password-service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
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

  async updatePasswordPolicy(
    payload: UpdatePasswordPolicyPayload,
    principal: Principal,
    tenantId: UUID,
  ): Promise<PasswordPolicy> {
    await this.authz.enforceOrThrow(principal, 'password-policy:update', {
      kind: 'tenant',
      tenant: principal.tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/tenant`,
    });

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

    const historyCount: number | null = payload.history.enabled
      ? (payload.history.count as number)
      : null;
    const maxAgeDays: number | null = payload.maxAge.enabled
      ? (payload.maxAge.days as number)
      : null;
    const minAgeDays: number | null = payload.minAge.enabled
      ? (payload.minAge.days as number)
      : null;

    // if maxLength is not provided, set it to minLength
    payload.maxLength = payload.maxLength ?? payload.minLength;
    const result = await this._passwordPolicyRepo.update(
      {
        minLength: payload.minLength,
        maxLength: payload.maxLength,
        requireUppercase: payload.requireUppercase,
        requireLowercase: payload.requireLowercase,
        requireNumber: payload.requireNumber,
        requireSpecialChar: payload.requireSpecialChar,
        enforceHistory: payload.history.enabled,
        historyCount,
        enableMaxAge: payload.maxAge.enabled,
        maxAgeDays,
        enableMinAge: payload.minAge.enabled,
        minAgeDays,
        requireChangeOnFirstLogin: payload.requireChangeOnFirstLogin,
        tenantId: tenantId.attributes.value,
      },
      principal.userId,
      new UUID(payload.id),
    );
    return result;
  }

  async getPasswordPoliciesByTenantId(
    tenantId: UUID,
    principal: Principal,
  ): Promise<PasswordPolicy | null> {
    await this.authz.enforceOrThrow(principal, 'tenant:read', {
      kind: 'tenant',
      tenant: principal.tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/tenant`,
    });
    return this._passwordPolicyRepo.getByTenantId(tenantId);
  }
}
