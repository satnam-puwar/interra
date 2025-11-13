import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
}

export class PasswordValidationService {
  constructor(private readonly passwordPolicyRepo: IPasswordRepository) {}

  async validatePassword(password: string, tenantId: UUID): Promise<PasswordValidationResult> {
    const policy = await this.passwordPolicyRepo.getByTenantId(tenantId);

    if (!policy) {
      throw new BadValueError('Password policy not found for tenant');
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
