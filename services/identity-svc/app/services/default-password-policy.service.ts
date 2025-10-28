import type {
  IDefaultPasswordPolicyService,
  UpdateDefaultPasswordPolicyPayload,
} from '@domain/interfaces/default-password-service';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import { BadValueError } from '@intterra/errors';
import type {
  IAuthorizationService,
  Principal,
} from '@intterra/authz/src/authorization-service.types';
import { SERVICE_NAME } from 'service-name';

export class DefaultPasswordPolicyService implements IDefaultPasswordPolicyService {
  private readonly _defaultPasswordPolicyRepo: IDefaultPasswordRepository;
  private readonly authz: IAuthorizationService;

  constructor(defaultPasswordPolicyRepo: IDefaultPasswordRepository, authz: IAuthorizationService) {
    this._defaultPasswordPolicyRepo = defaultPasswordPolicyRepo;
    this.authz = authz;
  }

  async getDefaultPasswordPolicy(principal: Principal): Promise<DefaultPasswordPolicy> {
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

    DefaultPasswordPolicyService.validatePasswordPolicyPayload(payload);

    // Get the existing policy entity
    const policy = await this._defaultPasswordPolicyRepo.get();

    // Normalize without mutating input. Default maxLength if missing to avoid exact-length enforcement.
    const maxLength = payload.maxLength ?? 128;

    // Set history count: only when enabled, must be a valid number
    let historyCount: number | null = null;
    if (payload.history.enabled) {
      if (typeof payload.history.count !== 'number') {
        throw new BadValueError('Password history count must be a number when history is enabled');
      }
      historyCount = payload.history.count;
    }

    // Set max age days: only when enabled, must be a valid number
    let maxAgeDays: number | null = null;
    if (payload.maxAge.enabled) {
      if (typeof payload.maxAge.days !== 'number') {
        throw new BadValueError(
          'Maximum password age days must be a number when max age is enabled',
        );
      }
      maxAgeDays = payload.maxAge.days;
    }

    // Set min age days: only when enabled, must be a valid number
    let minAgeDays: number | null = null;
    if (payload.minAge.enabled) {
      if (typeof payload.minAge.days !== 'number') {
        throw new BadValueError(
          'Minimum password age days must be a number when min age is enabled',
        );
      }
      minAgeDays = payload.minAge.days;
    }

    // Update the entity with the new attributes
    policy.update(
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
      },
      principal.userId,
    );

    // Save the updated entity through the repository
    const result = await this._defaultPasswordPolicyRepo.save(policy);

    return result;
  }

  private static validatePasswordPolicyPayload(payload: UpdateDefaultPasswordPolicyPayload): void {
    // Enforce minimum length
    if (payload.minLength < 1) {
      throw new BadValueError('Minimum password length must be at least 1');
    }
    // Validate maximum length is not less than minimum length
    if (payload.maxLength != null && payload.maxLength < payload.minLength) {
      throw new BadValueError('Password maximum length should be more than minimum length');
    }

    // Validate history settings
    if (payload.history.enabled) {
      if (typeof payload.history.count !== 'number' || payload.history.count < 1) {
        throw new BadValueError(
          'Password history count should be at least 1 when history enforcement is enabled',
        );
      }
      if (payload.history.count > 24) {
        throw new BadValueError('Password history count cannot exceed 24 when enabled');
      }
    }

    // Validate maximum age settings
    if (payload.maxAge.enabled) {
      if (typeof payload.maxAge.days !== 'number' || payload.maxAge.days < 1) {
        throw new BadValueError('Maximum password age must be at least 1 day when enabled');
      }
      if (payload.maxAge.days > 365) {
        throw new BadValueError('Maximum password age cannot exceed 365 days when enabled');
      }
    }

    // Validate minimum age settings
    if (payload.minAge.enabled) {
      if (typeof payload.minAge.days !== 'number' || payload.minAge.days < 1) {
        throw new BadValueError('Minimum password age must be at least 1 day when enabled');
      }
      if (payload.minAge.days > 90) {
        throw new BadValueError('Minimum password age cannot exceed 90 days when enabled');
      }
    }

    // Validate minimum age is not >= maximum age (when both enabled)
    if (
      payload.maxAge.enabled &&
      payload.minAge.enabled &&
      payload.minAge.days >= payload.maxAge.days
    ) {
      throw new BadValueError(
        'Maximum validity days of a password must be greater than minimum validity days',
      );
    }
  }
}
