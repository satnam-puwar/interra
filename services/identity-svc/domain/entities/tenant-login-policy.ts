import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface TenantLoginPolicyAttributes {
  tenantId: UUID;
  userActionId?: string | undefined;
  maxFailedAttempts?: number | undefined;
  lockDuration?: number | undefined;
  lockDurationUnit: 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
  loginPolicyName?: string | undefined;
  loginPolicyDescription?: string | undefined;
}

export class TenantLoginPolicy extends Entity<TenantLoginPolicyAttributes> {
  static create(attributes: TenantLoginPolicyAttributes, entityMetadata: EntityMetadata): TenantLoginPolicy {
    // Domain validation
    if (attributes.maxFailedAttempts !== undefined && attributes.maxFailedAttempts < 1) {
      throw new BadValueError('maxFailedAttempts must be at least 1');
    }

    if (attributes.lockDuration !== undefined && attributes.lockDuration < 1) {
      throw new BadValueError('lockDuration must be at least 1');
    }

    return new TenantLoginPolicy(attributes, entityMetadata);
  }

  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get userActionId(): string | undefined {
    return this.attributes.userActionId;
  }

  get maxFailedAttempts(): number | undefined {
    return this.attributes.maxFailedAttempts;
  }

  get lockDuration(): number | undefined {
    return this.attributes.lockDuration;
  }

  get lockDurationUnit(): 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS' {
    return this.attributes.lockDurationUnit;
  }

  get loginPolicyName(): string | undefined {
    return this.attributes.loginPolicyName;
  }

  get loginPolicyDescription(): string | undefined {
    return this.attributes.loginPolicyDescription;
  }

  updatePolicy(
    maxFailedAttempts: number,
    lockDuration: number,
    lockDurationUnit: 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS',
    actorId: UUID,
  ): void {
    if (maxFailedAttempts < 1) {
      throw new BadValueError('maxFailedAttempts must be at least 1');
    }

    if (lockDuration < 1) {
      throw new BadValueError('lockDuration must be at least 1');
    }

    const validUnits = ['MINUTES', 'HOURS', 'DAYS', 'WEEKS', 'MONTHS', 'YEARS'];
    if (!validUnits.includes(lockDurationUnit)) {
      throw new BadValueError(`lockDurationUnit must be one of: ${validUnits.join(', ')}`);
    }

    this.attributes.maxFailedAttempts = maxFailedAttempts;
    this.attributes.lockDuration = lockDuration;
    this.attributes.lockDurationUnit = lockDurationUnit;
    this.touch(actorId);
  }

  setUserActionId(userActionId: string, actorId: UUID): void {
    this.attributes.userActionId = userActionId;
    this.touch(actorId);
  }
}
