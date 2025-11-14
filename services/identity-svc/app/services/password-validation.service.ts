import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
}

export class PasswordValidationService {
  constructor(
    private readonly passwordPolicyRepo: IPasswordRepository,
    private readonly defaultPasswordPolicyRepo: IDefaultPasswordRepository,
  ) {}

  async validatePassword(password: string, tenantId: UUID): Promise<PasswordValidationResult> {
    // Try to get tenant-specific policy, fall back to default if not provisioned yet
    let policy = await this.passwordPolicyRepo.getByTenantId(tenantId);

    if (!policy) {
      // Fall back to default policy if tenant policy hasn't been materialized yet
      const defaultPolicy = await this.defaultPasswordPolicyRepo.get();
      // Convert DefaultPasswordPolicy to the same shape as PasswordPolicy for validation
      policy = {
        attributes: {
          minLength: defaultPolicy.attributes.minLength,
          maxLength: defaultPolicy.attributes.maxLength ?? null,
          requireUppercase: defaultPolicy.attributes.requireUppercase,
          requireLowercase: defaultPolicy.attributes.requireLowercase,
          requireNumber: defaultPolicy.attributes.requireNumber,
          requireSpecialChar: defaultPolicy.attributes.requireSpecialChar,
        },
      } as ReturnType<IPasswordRepository['getByTenantId']> extends Promise<infer T> ? NonNullable<T> : never;
    }

    const errors: string[] = [];

    // Check length
    if (password.length < policy.attributes.minLength) {
      errors.push(`Password must be at least ${policy.attributes.minLength} characters long`);
    }
    if (policy.attributes.maxLength && password.length > policy.attributes.maxLength) {
      errors.push(`Password must be at most ${policy.attributes.maxLength} characters long`);
    }

    // Check character requirements
    if (policy.attributes.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    if (policy.attributes.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    if (policy.attributes.requireNumber && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    if (policy.attributes.requireSpecialChar && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  async validatePasswordOrThrow(password: string, tenantId: UUID): Promise<void> {
    const result = await this.validatePassword(password, tenantId);
    if (!result.isValid) {
      throw new BadValueError(`Password does not meet policy requirements: ${result.errors.join(', ')}`);
    }
  }
}
