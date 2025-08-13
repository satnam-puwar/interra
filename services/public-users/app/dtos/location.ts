import type { Location } from '@domain/entities/location';


export interface CreateLocationRequestDTO {
  name: string;
  address: string;
  latitude: number;
  longitude?: number;
  radiusMiles: number;
}

export interface LocationDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  attributes: {
    name: string;
    latitude: number;
    longitude: number;
    address: string;
    radiusMiles: number;
  };
}

export function transformLocationToDTO(location: Location): LocationDTO {
  return {
    id: location.id.attributes.value,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
    createdBy: location.createdBy.attributes.value,
    attributes: {
      name: location.attributes.name,
      address: location.attributes.address ?? '', // Use nullish coalescing operator
      latitude: location.attributes.latitude,
      longitude: Number(location.attributes.longitude),
      radiusMiles: Number(location.attributes.radiusMiles)
    },
  };
}

export interface LocationWithModulesDTO {
  id: string;
  name: string;
  modules: Array<{
    id: string;
    name: string;
    latitude: number | null;
    longitude: number | null;
    radiusMiles: number | null;
  }>
};
