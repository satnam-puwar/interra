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

    if (payload.maxLength !== undefined && payload.maxLength <= payload.minLength)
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

    // If maxLength is not provided, use a safe default greater than minLength
    // Use 256 as a reasonable upper limit, but ensure it's > minLength
    const maxLength = payload.maxLength ?? Math.max(payload.minLength + 1, 256);

    // Sync password policy to FusionAuth FIRST to ensure it succeeds before updating DB
    const tenant = await this._tenantRepository.getById(tenantId);
    if (!tenant) {
      throw new NotFoundError('Tenant not found');
    }

    if (tenant.attributes.externalAuthId !== null && tenant.attributes.externalAuthId.trim() !== '') {
      // Sync to FusionAuth first - if this fails, we don't update our DB
      await this._externalAuthRepository.updateExternalTenantPasswordPolicy(
        new UUID(tenant.attributes.externalAuthId),
        {
          minLength: payload.minLength,
          maxLength,
          requireUppercase: payload.requireUppercase,
          requireLowercase: payload.requireLowercase,
          requireNumber: payload.requireNumber,
          requireSpecialChar: payload.requireSpecialChar,
          enforceHistory: payload.history.enabled,
          historyCount: payload.history.count ?? undefined,
          enableMaxAge: payload.maxAge.enabled,
          maxAgeDays: payload.maxAge.days ?? undefined,
          enableMinAge: payload.minAge.enabled,
          minAgeDays: payload.minAge.days ?? undefined,
          requireChangeOnFirstLogin: payload.requireChangeOnFirstLogin,
        },
      );
    }

    // Only save to DB if FusionAuth sync succeeded (or tenant has no externalAuthId)
    // Convert null to undefined for count/days to match entity structure
    const result = await this._passwordPolicyRepo.save(
      {
        minLength: payload.minLength,
        maxLength,
        requireUppercase: payload.requireUppercase,
        requireLowercase: payload.requireLowercase,
        requireNumber: payload.requireNumber,
        requireSpecialChar: payload.requireSpecialChar,
        history: {
          enabled: payload.history.enabled,
          count: payload.history.enabled ? (payload.history.count ?? undefined) : undefined,
        },
        maxAge: {
          enabled: payload.maxAge.enabled,
          days: payload.maxAge.enabled ? (payload.maxAge.days ?? undefined) : undefined,
        },
        minAge: {
          enabled: payload.minAge.enabled,
          days: payload.minAge.enabled ? (payload.minAge.days ?? undefined) : undefined,
        },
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
