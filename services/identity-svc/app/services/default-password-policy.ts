import type {
  IDefaultPasswordPolicyService,
  UpdateDefaultPasswordPolicyPayload,
} from '@domain/interfaces/default-password-service';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy';
import { BadValueError } from '@intterra/errors';
import type {
  IAuthorizationService,
  Principal,
} from '@intterra/authz/src/authorization-service.types';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class DefaultPasswordPolicyService implements IDefaultPasswordPolicyService {
  private readonly _defaultPasswordPolicyRepo: IDefaultPasswordRepository;
  private readonly authz: IAuthorizationService;

  constructor(defaultPasswordPolicyRepo: IDefaultPasswordRepository, authz: IAuthorizationService) {
    this._defaultPasswordPolicyRepo = defaultPasswordPolicyRepo;
    this.authz = authz;
  }

  async getDefaultPasswordPolicy(principal?: Principal): Promise<DefaultPasswordPolicy> {
    // If principal is provided, enforce authorization (for tenant-based access)
    if (principal) {
      await this.authz.enforceOrThrow(principal, 'tenant:read', {
        kind: 'tenant',
        tenant: principal.tenantId.attributes.value,
        service: SERVICE_NAME,
        uri: `tenant/${principal.tenantId.attributes.value}/default-password-policy`,
      });
    }

    return this._defaultPasswordPolicyRepo.get();
  }

  async updateDefaultPasswordPolicy(
    payload: UpdateDefaultPasswordPolicyPayload,
  ): Promise<DefaultPasswordPolicy> {
    // No authentication required for PUT as per requirements

    // Validate the payload using the same logic as existing password policy service
    DefaultPasswordPolicyService.validatePasswordPolicyPayload(payload);

    // Set optional fields to null if their corresponding enabled flag is false
    if (!payload.history.enabled) payload.history.count = null;
    if (!payload.maxAge.enabled) payload.maxAge.days = null;
    if (!payload.minAge.enabled) payload.minAge.days = null;

    // If maxLength is not provided, set it to minLength
    payload.maxLength = payload.maxLength ?? payload.minLength;

    // Use system user ID for update operations without authentication
    const systemUserId = new UUID('12345678-1234-4123-a123-123456789012');

    const result = await this._defaultPasswordPolicyRepo.update(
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
      },
      systemUserId,
    );

    return result;
  }

  private static validatePasswordPolicyPayload(payload: UpdateDefaultPasswordPolicyPayload): void {
    // Validate maximum length is not less than minimum length
    if (payload.maxLength && payload.maxLength < payload.minLength) {
      throw new BadValueError('Password maximum length should be more than minimum length');
    }

    // Validate history settings
    if (
      payload.history.enabled &&
      (payload.history.count === undefined ||
        payload.history.count === null ||
        payload.history.count < 1)
    ) {
      throw new BadValueError(
        'Password history count should be greater than 1 if history enforcement is enabled',
      );
    }

    // Validate maximum age settings
    if (
      payload.maxAge.enabled &&
      (payload.maxAge.days === undefined || payload.maxAge.days === null || payload.maxAge.days < 1)
    ) {
      throw new BadValueError('Maximum password age must be at least 1 day when enabled');
    }

    // Validate minimum age settings
    if (
      payload.minAge.enabled &&
      (payload.minAge.days === undefined || payload.minAge.days === null || payload.minAge.days < 1)
    ) {
      throw new BadValueError('Minimum password age must be at least 1 day when enabled');
    }

    // Validate minimum age is not greater than or equal to maximum age
    if (
      payload.maxAge.days !== undefined &&
      payload.maxAge.days !== null &&
      payload.minAge.days !== undefined &&
      payload.minAge.days !== null &&
      payload.minAge.days >= payload.maxAge.days
    ) {
      throw new BadValueError(
        'Maximum validity days of a password must be greater than minimum validity days',
      );
    }
  }
}
