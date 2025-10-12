import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface IncidentStatusAttributes {
  tenantId: UUID;
  value: string;
  active: boolean;
}

export class IncidentStatus extends Entity<IncidentStatusAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      value: string;
      active?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): IncidentStatus {
    if (attributes.value.trim().length === 0) {
      throw new BadValueError('Incident status value cannot be empty');
    }

    return new IncidentStatus(
      {
        tenantId: attributes.tenantId,
        value: attributes.value.trim(),
        active: attributes.active ?? true,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  activate(actorId: UUID): void {
    this.attributes.active = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.active = false;
    this.touch(actorId);
  }

  updateValue(newValue: string, actorId: UUID): void {
    if (newValue.trim().length === 0) {
      throw new BadValueError('Incident status value cannot be empty');
    }
    this.attributes.value = newValue.trim();
    this.touch(actorId);
  }
}
