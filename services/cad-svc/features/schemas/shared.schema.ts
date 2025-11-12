import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { Station } from '@domain/entities/station.entity';

// Request schema for creating a station
export const createStationRequestSchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 2000 })),
  identifier: Type.String({ maxLength: 100 }),
  status: Type.Optional(Type.String({ enum: ['Operational', 'Under Construction', 'Out of Service'] })),
  agencyId: Type.String({ format: 'uuid' }),
  jurisdictionLevel1Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel2Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel3Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel4Id: Type.Optional(Type.String({ format: 'uuid' })),
  startDate: Type.Optional(Type.String({ format: 'date-time' })),
  endDate: Type.Optional(Type.String({ format: 'date-time' })),
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  city: Type.Optional(Type.String()),
  state: Type.Optional(Type.String({ format: 'uuid' })),
  postalCode: Type.Optional(Type.String()),
  country: Type.Optional(Type.String({ format: 'uuid' })),
  latitude: Type.Optional(Type.Number({ minimum: -90, maximum: 90 })),
  longitude: Type.Optional(Type.Number({ minimum: -180, maximum: 180 })),
});

// DTO: separate root metadata and attributes (domain data) per entity pattern
export const stationResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.Optional(Type.String({ format: 'uuid' })),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    name: Type.String(),
    description: Type.Optional(Type.String()),
    identifier: Type.String(),
    agencyId: Type.String({ format: 'uuid' }),
    jurisdictionLevel1Id: Type.Optional(Type.String({ format: 'uuid' })),
    jurisdictionLevel2Id: Type.Optional(Type.String({ format: 'uuid' })),
    jurisdictionLevel3Id: Type.Optional(Type.String({ format: 'uuid' })),
    jurisdictionLevel4Id: Type.Optional(Type.String({ format: 'uuid' })),
    status: Type.Optional(Type.String({ enum: ['Operational', 'Under Construction', 'Out of Service'] })),
    startDate: Type.Optional(Type.String({ format: 'date-time' })),
    endDate: Type.Optional(Type.String({ format: 'date-time' })),
    address1: Type.Optional(Type.String()),
    address2: Type.Optional(Type.String()),
    city: Type.Optional(Type.String()),
    state: Type.Optional(Type.String({ format: 'uuid' })),
    postalCode: Type.Optional(Type.String()),
    country: Type.Optional(Type.String({ format: 'uuid' })),
    latitude: Type.Optional(Type.Number({ minimum: -90, maximum: 90 })),
    longitude: Type.Optional(Type.Number({ minimum: -180, maximum: 180 })),
    staffingLevel: Type.Optional(Type.Number()),
    active: Type.Optional(Type.Boolean()),
    version: Type.Optional(Type.Number()),
  }),
});

export type StationResponseDto = Static<typeof stationResponseSchema>;

export function mapStationResponseToDTO(station: Station): StationResponseDto {
  const attrs: Partial<StationResponseDto['attributes']> = {
    name: station.attributes.title,
    agencyId: station.attributes.agencyId.attributes.value,
  };

  if (station.attributes.description != null) attrs.description = station.attributes.description;
  if (station.attributes.identifier != null) attrs.identifier = station.attributes.identifier;
  // tenantId is required by the response schema - include it from the Station entity
  attrs.tenantId = station.attributes.tenantId.attributes.value;
  if (station.attributes.status != null) attrs.status = station.attributes.status;
  if (station.attributes.jurisdictionLevel1Id != null)
    attrs.jurisdictionLevel1Id = station.attributes.jurisdictionLevel1Id.attributes.value;
  if (station.attributes.jurisdictionLevel2Id != null)
    attrs.jurisdictionLevel2Id = station.attributes.jurisdictionLevel2Id.attributes.value;
  if (station.attributes.jurisdictionLevel3Id != null)
    attrs.jurisdictionLevel3Id = station.attributes.jurisdictionLevel3Id.attributes.value;
  if (station.attributes.jurisdictionLevel4Id != null)
    attrs.jurisdictionLevel4Id = station.attributes.jurisdictionLevel4Id.attributes.value;
  if (station.attributes.startDate != null) attrs.startDate = station.attributes.startDate.toISOString();
  if (station.attributes.endDate != null) attrs.endDate = station.attributes.endDate.toISOString();
  if (station.attributes.address1 != null) attrs.address1 = station.attributes.address1;
  if (station.attributes.address2 != null) attrs.address2 = station.attributes.address2;
  if (station.attributes.city != null) attrs.city = station.attributes.city;
  if (station.attributes.state != null) attrs.state = station.attributes.state.attributes.value;
  if (station.attributes.postalCode != null) attrs.postalCode = station.attributes.postalCode;
  if (station.attributes.country != null) attrs.country = station.attributes.country.attributes.value;
  if (station.attributes.latitude != null) attrs.latitude = station.attributes.latitude;
  if (station.attributes.longitude != null) attrs.longitude = station.attributes.longitude;
  if (station.attributes.staffingLevel != null) attrs.staffingLevel = station.attributes.staffingLevel;
  if (station.attributes.active != null) attrs.active = station.attributes.active;
  if (station.attributes.version != null) attrs.version = station.attributes.version;

  return {
    id: station.id.attributes.value,
    createdAt: station.createdAt.toISOString(),
    updatedAt: station.updatedAt.toISOString(),
    createdBy: station.createdBy.attributes.value,
    updatedBy: station.updatedBy.attributes.value,
    attributes: attrs as StationResponseDto['attributes'],
  };
}
