import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface TenantSessionSettingsAttributes {
  tenantId: UUID;
  maxConcurrentSessions: number;
  maxInactivePeriodSeconds: number;
}

export class TenantSessionSettings extends Entity<TenantSessionSettingsAttributes> {
  static create(attributes: TenantSessionSettingsAttributes, entityMetadata: EntityMetadata): TenantSessionSettings {
    // Validation
    if (attributes.maxConcurrentSessions < 1) {
      throw new BadValueError('maxConcurrentSessions must be at least 1');
    }
    if (attributes.maxInactivePeriodSeconds < 1) {
      throw new BadValueError('maxInactivePeriodSeconds must be at least 1 second');
    }

    return new TenantSessionSettings(attributes, entityMetadata);
  }

  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get maxConcurrentSessions(): number {
    return this.attributes.maxConcurrentSessions;
  }

  get maxInactivePeriodSeconds(): number {
    return this.attributes.maxInactivePeriodSeconds;
  }

  updateMaxConcurrentSessions(maxConcurrentSessions: number, actorId: UUID): void {
    if (maxConcurrentSessions < 1) {
      throw new BadValueError('maxConcurrentSessions must be at least 1');
    }
    this.attributes.maxConcurrentSessions = maxConcurrentSessions;
    this.touch(actorId);
  }

  updateMaxInactivePeriodSeconds(maxInactivePeriodSeconds: number, actorId: UUID): void {
    if (maxInactivePeriodSeconds < 1) {
      throw new BadValueError('maxInactivePeriodSeconds must be at least 1 second');
    }
    this.attributes.maxInactivePeriodSeconds = maxInactivePeriodSeconds;
    this.touch(actorId);
  }

  updateSettings(
    updates: {
      maxConcurrentSessions?: number;
      maxInactivePeriodSeconds?: number;
    },
    actorId: UUID,
  ): void {
    if (updates.maxConcurrentSessions !== undefined) {
      this.updateMaxConcurrentSessions(updates.maxConcurrentSessions, actorId);
    }
    if (updates.maxInactivePeriodSeconds !== undefined) {
      this.updateMaxInactivePeriodSeconds(updates.maxInactivePeriodSeconds, actorId);
    }
  }
}
