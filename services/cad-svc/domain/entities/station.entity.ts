import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { Coordinate } from '@intterra/shared-domain/value-objects';

export type StationStatus = 'Operational' | 'Under Construction' | 'Out of Service';
export type StationAttributes = {
  tenantId: UUID;
  title: string;
  description?: string;
  identifier: string;
  agencyId: UUID;
  jurisdictions?: UUID[];
  address1?: string;
  address2?: string;
  city?: string;
  state?: UUID;
  postalCode?: string;
  country?: UUID;
  latitude?: number;
  longitude?: number;
  staffingLevel?: number;
  version: number;
  active: boolean;
  status: StationStatus;
  startDate?: Date;
  endDate?: Date;
};

export class Station extends Entity<StationAttributes> {
  static create(attrs: StationAttributes, metadata: EntityMetadata): Station {
    if (!attrs.title || attrs.title.trim().length === 0) {
      throw new BadValueError('title is required');
    }

    // Ensure latitude and longitude are both provided or both absent
    const hasLat = attrs.latitude !== undefined && attrs.latitude !== null;
    const hasLon = attrs.longitude !== undefined && attrs.longitude !== null;
    if (hasLat !== hasLon) {
      throw new BadValueError('Latitude and longitude must both be provided or both be absent');
    }
    if (hasLat && hasLon) {
      // Validate coordinates using Coordinate VO (EPSG:4326)
      const lat = attrs.latitude!;
      const lon = attrs.longitude!;
      new Coordinate({ wkid: 4326, coordinate: { lat, lon } });
    }

    const attributes: StationAttributes = {
      tenantId: attrs.tenantId,
      title: attrs.title,
      identifier: attrs.identifier,
      agencyId: attrs.agencyId,
      jurisdictions: attrs.jurisdictions ?? [],
      version: attrs.version ?? 1,
      active: attrs.active ?? true,
      status: attrs.status ?? 'Operational',
      ...(attrs.description !== undefined ? { description: attrs.description } : {}),
      ...(attrs.address1 !== undefined ? { address1: attrs.address1 } : {}),
      ...(attrs.address2 !== undefined ? { address2: attrs.address2 } : {}),
      ...(attrs.city !== undefined ? { city: attrs.city } : {}),
      ...(attrs.state !== undefined ? { state: attrs.state } : {}),
      ...(attrs.postalCode !== undefined ? { postalCode: attrs.postalCode } : {}),
      ...(attrs.country !== undefined ? { country: attrs.country } : {}),
      ...(attrs.latitude !== undefined ? { latitude: attrs.latitude } : {}),
      ...(attrs.longitude !== undefined ? { longitude: attrs.longitude } : {}),
      ...(attrs.staffingLevel !== undefined ? { staffingLevel: attrs.staffingLevel } : {}),
      ...(attrs.startDate !== undefined ? { startDate: attrs.startDate } : {}),
      ...(attrs.endDate !== undefined ? { endDate: attrs.endDate } : {}),
    };

    return new Station(attributes, metadata);
  }

  updateTitle(newTitle: string, actorId: UUID): void {
    if (!newTitle || newTitle.trim().length === 0) throw new BadValueError('title cannot be empty');
    this.attributes.title = newTitle;
    this.touch(actorId);
  }
}
