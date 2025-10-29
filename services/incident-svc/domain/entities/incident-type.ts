import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface IncidentTypeAttributes {
  tenantId: UUID;
  value: string;
  description?: string | undefined;
  active: boolean;
}

export class IncidentType extends Entity<IncidentTypeAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      value: string;
      description?: string | undefined;
      active?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): IncidentType {
    if (attributes.value.trim().length === 0) {
      throw new BadValueError('Incident type value cannot be empty');
    }

    return new IncidentType(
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
      throw new BadValueError('Incident type value cannot be empty');
    }
    this.attributes.value = newValue.trim();
    this.touch(actorId);
  }

  updateDescription(description: string | undefined, actorId: UUID): void {
    this.attributes.description = description;
    this.touch(actorId);
  }
}
