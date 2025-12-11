import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface TenantLoginPolicyLockConfiguration {
  duration: number;
  durationUnit: 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
}

export interface TenantLoginPolicyAttributes {
  tenantId: UUID;
  maxFailedAttempts: number;
  lockConfiguration: TenantLoginPolicyLockConfiguration;
  loginPolicyName: string;
  loginPolicyDescription?: string | undefined;
}

export class TenantLoginPolicy extends Entity<TenantLoginPolicyAttributes> {
  static create(attributes: TenantLoginPolicyAttributes, entityMetadata: EntityMetadata): TenantLoginPolicy {
    // Domain validation
    if (attributes.maxFailedAttempts < 3) {
      throw new BadValueError('maxFailedAttempts must be at least 3');
    }

    if (attributes.lockConfiguration.duration < 1) {
      throw new BadValueError('lockDuration must be at least 1');
    }

    return new TenantLoginPolicy(attributes, entityMetadata);
  }

  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get maxFailedAttempts(): number {
    return this.attributes.maxFailedAttempts;
  }

  get lockConfiguration(): TenantLoginPolicyLockConfiguration {
    return this.attributes.lockConfiguration;
  }

  get loginPolicyName(): string {
    return this.attributes.loginPolicyName;
  }

  get loginPolicyDescription(): string | undefined {
    return this.attributes.loginPolicyDescription;
  }

  updatePolicy(
    maxFailedAttempts: number,
    lockConfiguration: TenantLoginPolicyLockConfiguration,
    actorId: UUID,
    options?: {
      loginPolicyName?: string;
      loginPolicyDescription?: string;
    },
  ): void {
    if (maxFailedAttempts < 3) {
      throw new BadValueError('maxFailedAttempts must be at least 3');
    }

    if (lockConfiguration.duration < 1) {
      throw new BadValueError('lockDuration must be at least 1');
    }

    const validUnits = ['MINUTES', 'HOURS', 'DAYS', 'WEEKS', 'MONTHS', 'YEARS'];
    if (!validUnits.includes(lockConfiguration.durationUnit)) {
      throw new BadValueError(`lockDurationUnit must be one of: ${validUnits.join(', ')}`);
    }

    this.attributes.maxFailedAttempts = maxFailedAttempts;
    this.attributes.lockConfiguration = lockConfiguration;

    if (options?.loginPolicyName !== undefined) {
      this.attributes.loginPolicyName = options.loginPolicyName;
    }
    if (options?.loginPolicyDescription !== undefined) {
      this.attributes.loginPolicyDescription = options.loginPolicyDescription;
    }

    this.touch(actorId);
  }
}
