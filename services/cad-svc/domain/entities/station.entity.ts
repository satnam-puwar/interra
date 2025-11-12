import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type StationAttributes = {
  title: string;
  description?: string | null;
  identifier?: string | null;
  agencyId: UUID;
  jurisdictionLevel1Id?: UUID | null;
  jurisdictionLevel2Id?: UUID | null;
  jurisdictionLevel3Id?: UUID | null;
  jurisdictionLevel4Id?: UUID | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: UUID | null;
  postalCode?: string | null;
  country?: UUID | null;
  latitude?: number | null;
  longitude?: number | null;
  staffingLevel?: number | null;
  version: number;
  active: boolean;
  status: string;
  startDate?: Date | null;
  endDate?: Date | null;
};

export class Station extends Entity<StationAttributes> {
  static create(
    attrs: {
      title: string;
      description?: string | null;
      identifier?: string | null;
      agencyId: UUID;
      jurisdictionLevel1Id?: UUID | null;
      jurisdictionLevel2Id?: UUID | null;
      jurisdictionLevel3Id?: UUID | null;
      jurisdictionLevel4Id?: UUID | null;
      address1?: string | null;
      address2?: string | null;
      city?: string | null;
      state?: UUID | null;
      postalCode?: string | null;
      country?: UUID | null;
      latitude?: number | null;
      longitude?: number | null;
      startDate?: Date | null;
      endDate?: Date | null;
      staffingLevel?: number | null;
      version?: number;
      active?: boolean;
      status?: string;
    },
    metadata: EntityMetadata,
  ): Station {
    if (!attrs.title || attrs.title.trim().length === 0) {
      throw new BadValueError('title is required');
    }

    if (typeof (attrs.agencyId as unknown as { attributes?: { value?: string } })?.attributes?.value !== 'string') {
      throw new BadValueError('agencyId is required');
    }

    // If latitude/longitude provided ensure both are numbers and in range
    if (
      (attrs.latitude !== undefined && attrs.latitude !== null) ||
      (attrs.longitude !== undefined && attrs.longitude !== null)
    ) {
      const lat = attrs.latitude;
      const lon = attrs.longitude;
      if (typeof lat !== 'number' || Number.isNaN(lat) || lat < -90 || lat > 90) {
        throw new BadValueError('latitude must be a number between -90 and 90');
      }
      if (typeof lon !== 'number' || Number.isNaN(lon) || lon < -180 || lon > 180) {
        throw new BadValueError('longitude must be a number between -180 and 180');
      }
    }

    const attributes: StationAttributes = {
      title: attrs.title,
      description: attrs.description ?? null,
      identifier: attrs.identifier ?? null,
      agencyId: attrs.agencyId,
      jurisdictionLevel1Id: attrs.jurisdictionLevel1Id ?? null,
      jurisdictionLevel2Id: attrs.jurisdictionLevel2Id ?? null,
      jurisdictionLevel3Id: attrs.jurisdictionLevel3Id ?? null,
      jurisdictionLevel4Id: attrs.jurisdictionLevel4Id ?? null,
      address1: attrs.address1 ?? null,
      address2: attrs.address2 ?? null,
      city: attrs.city ?? null,
      state: attrs.state ?? null,
      postalCode: attrs.postalCode ?? null,
      country: attrs.country ?? null,
      latitude: typeof attrs.latitude === 'number' ? attrs.latitude : null,
      longitude: typeof attrs.longitude === 'number' ? attrs.longitude : null,
      staffingLevel: attrs.staffingLevel ?? null,
      version: attrs.version ?? 1,
      active: attrs.active ?? true,
      status: attrs.status ?? 'Operational',
      startDate: attrs.startDate ?? null,
      endDate: attrs.endDate ?? null,
    };

    return new Station(attributes, metadata);
  }

  // Example helper to update station title
  updateTitle(newTitle: string, actorId: UUID): void {
    if (!newTitle || newTitle.trim().length === 0) throw new BadValueError('title cannot be empty');
    this.attributes.title = newTitle;
    this.touch(actorId);
  }
}
