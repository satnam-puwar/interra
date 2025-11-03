import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface CauseOfFireAttributes {
  tenantId: UUID;
  value: string;
  description?: string | undefined;
  active: boolean;
}

export class CauseOfFire extends Entity<CauseOfFireAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      value: string;
      description?: string | undefined;
      active?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): CauseOfFire {
    if (attributes.value.trim().length === 0) {
      throw new BadValueError('Cause of fire value cannot be empty or null');
    }
    return new CauseOfFire(
      {
        tenantId: attributes.tenantId,
        value: attributes.value.trim(),
        description: attributes.description,
        active: attributes.active ?? true,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  updateValue(newValue: string, actorId: UUID): void {
    if (newValue.trim().length === 0) {
      throw new BadValueError('Cause of fire value cannot be empty or null');
    }
    this.attributes.value = newValue.trim();
    this.touch(actorId);
  }

  updateDescription(description: string | undefined, actorId: UUID): void {
    this.attributes.description = description;
    this.touch(actorId);
  }

  updateActive(active: boolean, actorId: UUID): void {
    this.attributes.active = active;
    this.touch(actorId);
  }
}
