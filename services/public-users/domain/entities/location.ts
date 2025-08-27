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

  updateName(name: string): void {
    this.attributes.name = name.trim();
    this.touch(this.createdBy);
  }

  updateLocationGeometry(
    locationInfo: Partial<{
      address: string;
      latitude: number;
      longitude: number;
      radiusMiles: number;
    }>,
  ): void {
    if (locationInfo.address !== undefined) this.attributes.address = locationInfo.address;
    if (locationInfo.latitude !== undefined) this.attributes.latitude = locationInfo.latitude;
    if (locationInfo.longitude !== undefined) this.attributes.longitude = locationInfo.longitude;
    if (locationInfo.radiusMiles !== undefined) {
      this.attributes.radiusMiles = locationInfo.radiusMiles;
    }
    this.touch(this.createdBy);
  }

  updatePrimaryStatus(isPrimary: boolean): void {
    this.attributes.isPrimary = isPrimary;
    this.touch(this.createdBy);
  }
}
