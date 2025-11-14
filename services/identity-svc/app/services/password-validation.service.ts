import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
}

interface ValidationPolicy {
  minLength: number;
  maxLength: number | null;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
}

export class PasswordValidationService {
  constructor(
    private readonly passwordPolicyRepo: IPasswordRepository,
    private readonly defaultPasswordPolicyRepo: IDefaultPasswordRepository,
  ) {}

  async validatePassword(password: string, tenantId: UUID): Promise<PasswordValidationResult> {
    // Try to get tenant-specific policy, fall back to default if not provisioned yet
    const tenantPolicy = await this.passwordPolicyRepo.getByTenantId(tenantId);

    let policy: ValidationPolicy;
    if (tenantPolicy) {
      policy = {
        minLength: tenantPolicy.attributes.minLength,
        maxLength: tenantPolicy.attributes.maxLength,
        requireUppercase: tenantPolicy.attributes.requireUppercase,
        requireLowercase: tenantPolicy.attributes.requireLowercase,
        requireNumber: tenantPolicy.attributes.requireNumber,
        requireSpecialChar: tenantPolicy.attributes.requireSpecialChar,
      };
    } else {
      // Fall back to default policy if tenant policy hasn't been materialized yet
      const defaultPolicy = await this.defaultPasswordPolicyRepo.get();
      policy = {
        minLength: defaultPolicy.attributes.minLength,
        maxLength: defaultPolicy.attributes.maxLength ?? null,
        requireUppercase: defaultPolicy.attributes.requireUppercase,
        requireLowercase: defaultPolicy.attributes.requireLowercase,
        requireNumber: defaultPolicy.attributes.requireNumber,
        requireSpecialChar: defaultPolicy.attributes.requireSpecialChar,
      };
    }

    const errors: string[] = [];

    // Check length
    if (password.length < policy.minLength) {
      errors.push(`Password must be at least ${policy.minLength} characters long`);
    }
    if (policy.maxLength !== null && policy.maxLength > 0 && password.length > policy.maxLength) {
      errors.push(`Password must be at most ${policy.maxLength} characters long`);
    }

    // Check character requirements
    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    if (policy.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    if (policy.requireNumber && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    if (policy.requireSpecialChar && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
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
