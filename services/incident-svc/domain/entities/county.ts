import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface CountyAttributes {
  stateId: UUID;
  fipsCounty: string;
  fipsCode: string;
  name: string;
}

export class County extends Entity<CountyAttributes> {
  static create(
    attributes: {
      stateId: UUID;
      fipsCounty: string;
      fipsCode: string;
      name: string;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): County {
    if (attributes.name.trim().length === 0) {
      throw new BadValueError('County name cannot be empty');
    }

    if (attributes.fipsCounty.trim().length === 0) {
      throw new BadValueError('FIPS county code cannot be empty');
    }

    if (attributes.fipsCode.trim().length === 0) {
      throw new BadValueError('FIPS code cannot be empty');
    }

    return new County(
      {
        stateId: attributes.stateId,
        fipsCounty: attributes.fipsCounty.trim(),
        fipsCode: attributes.fipsCode.trim(),
        name: attributes.name.trim(),
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  updateName(newName: string, actorId: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('County name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(actorId);
  }
}
