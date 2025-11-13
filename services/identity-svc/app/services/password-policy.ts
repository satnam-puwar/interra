import type { UpdatePasswordPolicyPayload, IPasswordPolicyService } from '@domain/interfaces/password-service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IOauth2Repository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { PasswordPolicy } from '@domain/entities/password-policy';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { IAuthorizationService, Principal } from '@intterra/authz/src/authorization-service.types';
import { SERVICE_NAME } from 'service-name';

export class PasswordPolicyService implements IPasswordPolicyService {
  private readonly _passwordPolicyRepo: IPasswordRepository;
  private readonly _tenantRepository: ITenantRepository;
  private readonly _externalAuthRepository: IOauth2Repository;
  private readonly authz: IAuthorizationService;
  constructor(
    passwordPolicyRepo: IPasswordRepository,
    tenantRepository: ITenantRepository,
    externalAuthRepository: IOauth2Repository,
    authz: IAuthorizationService,
  ) {
    this._passwordPolicyRepo = passwordPolicyRepo;
    this._tenantRepository = tenantRepository;
    this._externalAuthRepository = externalAuthRepository;
    this.authz = authz;
  }

  async updatePasswordPolicy(
    payload: UpdatePasswordPolicyPayload,
    principal: Principal,
    tenantId: UUID,
  ): Promise<PasswordPolicy> {
    await this.authz.enforceOrThrow(principal, 'password-policy:update', {
      kind: 'tenant',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/tenant`,
    });

    if (payload.maxLength !== null && payload.maxLength !== undefined && payload.maxLength <= payload.minLength)
      throw new BadValueError('Password maximum length must be greater than minimum length');

    if (
      payload.history.enabled === true &&
      (payload.history.count === undefined || payload.history.count === null || payload.history.count < 1)
    )
      throw new BadValueError('Password history count should be greater than 1 if history enforcement is enabled');

    if (
      payload.maxAge.enabled === true &&
      (payload.maxAge.days === undefined || payload.maxAge.days === null || payload.maxAge.days < 1)
    )
      throw new BadValueError('Maximum password age must be at least 1 day when enabled');

    if (
      payload.minAge.enabled === true &&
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
      throw new BadValueError('Maximum validity days of a password must be greater than minimum validity days');

    const historyCount: number | null = Boolean(payload.history.enabled) ? (payload.history.count as number) : null;
    const maxAgeDays: number | null = Boolean(payload.maxAge.enabled) ? (payload.maxAge.days as number) : null;
    const minAgeDays: number | null = Boolean(payload.minAge.enabled) ? (payload.minAge.days as number) : null;

    // If maxLength is not provided, use a safe default greater than minLength
    // Use 256 as a reasonable upper limit, but ensure it's > minLength
    const maxLength = payload.maxLength ?? Math.max(payload.minLength + 1, 256);

    // Sync password policy to FusionAuth FIRST to ensure it succeeds before updating DB
    const tenant = await this._tenantRepository.getById(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant with id ${tenantId.attributes.value} not found`);
    }

    if (tenant.attributes.externalAuthId) {
      // Sync to FusionAuth first - if this fails, we don't update our DB
      await this._externalAuthRepository.updateExternalTenantPasswordPolicy(tenant.attributes.externalAuthId, {
        minLength: payload.minLength,
        maxLength,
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
      });
    }

    // Only save to DB if FusionAuth sync succeeded (or tenant has no externalAuthId)
    const result = await this._passwordPolicyRepo.save(
      {
        minLength: payload.minLength,
        maxLength,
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

  async getPasswordPoliciesByTenantId(tenantId: UUID, principal: Principal): Promise<PasswordPolicy | null> {
    await this.authz.enforceOrThrow(principal, 'tenant:read', {
      kind: 'tenant',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/tenant`,
    });
    return this._passwordPolicyRepo.getByTenantId(tenantId);
  }
}
