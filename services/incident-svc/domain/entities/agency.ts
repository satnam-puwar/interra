import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface AgencyAttributes {
  tenantId: UUID;
  name: string;
  description?: string | undefined;
}

export class Agency extends Entity<AgencyAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      name: string;
      description?: string | undefined;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): Agency {
    if (attributes.name.trim().length === 0) {
      throw new BadValueError('Agency name cannot be empty');
    }

    return new Agency(
      {
        tenantId: attributes.tenantId,
        name: attributes.name.trim(),
        description: attributes.description,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  updateName(newName: string, actorId: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('Agency name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(actorId);
  }

  updateDescription(description: string | undefined, actorId: UUID): void {
    this.attributes.description = description;
    this.touch(actorId);
  }
}
