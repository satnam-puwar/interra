import { BadValueError } from '@intterra/errors';
import { Entity } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface LocationAttributes {
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
  isActive: boolean;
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
      isActive: boolean;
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
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        updatedBy: createdBy, // set same as creator initially
      },
    );
  }

  // --- Domain behaviors ---

  activate(updatedBy: UUID): void {
    this.attributes.isActive = true;
    this.touch(updatedBy);
  }

  deactivate(updatedBy: UUID): void {
    this.attributes.isActive = false;
    this.touch(updatedBy);
  }

  renameLocation(newName: string, updatedBy: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('Location name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(updatedBy);
  }

  updateLocationDetails(
    details: {
      userId?: string;
      name?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      radiusMiles?: number;
      isPrimary?: boolean;
    },
    updatedBy: UUID,
  ): void {
    let updated = false;

    if (details.name !== undefined) {
      if (details.name.trim().length === 0) {
        throw new BadValueError('Location name cannot be empty');
      }
      this.attributes.name = details.name.trim();
      updated = true;
    }

    if (details.address !== undefined) {
      this.attributes.address = details.address;
      updated = true;
    }

    if (details.latitude !== undefined) {
      if (details.latitude < -90 || details.latitude > 90) {
        throw new BadValueError('Latitude must be between -90 and 90');
      }
      this.attributes.latitude = details.latitude;
      updated = true;
    }

    if (details.longitude !== undefined) {
      if (details.longitude !== null && (details.longitude < -180 || details.longitude > 180)) {
        throw new BadValueError('Longitude must be between -180 and 180');
      }
      this.attributes.longitude = details.longitude;
      updated = true;
    }

    if (details.radiusMiles !== undefined) {
      if (
        details.radiusMiles !== null &&
        (!Number.isFinite(details.radiusMiles) || details.radiusMiles < 0)
      ) {
        throw new BadValueError('radiusMiles must be >= 0');
      }
      this.attributes.radiusMiles = details.radiusMiles;
      updated = true;
    }

    if (details.isPrimary !== undefined) {
      this.attributes.isPrimary = details.isPrimary;
      updated = true;
    }

    if (details.userId !== undefined) {
      this.attributes.userId = new UUID(details.userId);
      updated = true;
    }

    if (updated) {
      this.touch(updatedBy);
    }
  }
}
