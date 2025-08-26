import { BadValueError } from '@intterra/errors';
import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface LocationAttributes {
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
}

export class Location extends Entity<LocationAttributes> {
  static create(
    attributes: {
      userId: UUID;
      name: string;
      address: string;
      latitude: number;
      longitude: number;
      radiusMiles: number;
      isPrimary: boolean;
    },
    createdBy: UUID,
  ): Location {
    if (attributes.name.trim().length === 0) {
      throw new BadValueError('Location name cannot be empty');
    }

    if (
      !Number.isFinite(attributes.latitude) ||
      attributes.latitude < -90 ||
      attributes.latitude > 90
    ) {
      throw new BadValueError('Latitude must be between -90 and 90');
    }

    if (attributes.longitude !== null && attributes.longitude !== undefined) {
      if (
        !Number.isFinite(attributes.longitude) ||
        attributes.longitude < -180 ||
        attributes.longitude > 180
      ) {
        throw new BadValueError('Longitude must be between -180 and 180');
      }
    }
    if (attributes.radiusMiles !== null && attributes.radiusMiles !== undefined) {
      if (!Number.isFinite(attributes.radiusMiles) || attributes.radiusMiles < 0) {
        throw new BadValueError('radiusMiles must be >= 0');
      }
    }

    return new Location(
      {
        userId: attributes.userId,
        name: attributes.name.trim(),
        address: attributes.address,
        latitude: attributes.latitude,
        longitude: attributes.longitude,
        radiusMiles: attributes.radiusMiles,
        isPrimary: attributes.isPrimary ?? false,
      },
      {
        createdBy,
        updatedBy: createdBy, // set same as creator initially
      },
    );
  }
}
