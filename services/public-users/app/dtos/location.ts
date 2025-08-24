import type { Location } from '@domain/entities/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationRequestDTO {
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude?: number;
  radiusMiles: number;
  isPrimary: boolean;
}

export interface LocationDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    userId: string;
    name: string;
    latitude: number;
    longitude: number;
    address: string;
    radiusMiles: number;
    isPrimary: boolean;
  };
}

export function transformLocationToDTO(location: Location): LocationDTO {
  const userId = location.attributes.userId.attributes.value;
  return {
    id: location.id.attributes.value,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
    createdBy: userId,
    updatedBy: userId,
    attributes: {
      userId: userId,
      name: location.attributes.name ?? '',
      address: location.attributes.address ?? '', // Use nullish coalescing operator
      latitude: location.attributes.latitude,
      longitude: Number(location.attributes.longitude),
      radiusMiles: Number(location.attributes.radiusMiles),
      isPrimary: location.attributes.isPrimary ?? false,
    },
  };
}

export interface LocationWithModulesDTO {
  id: string;
  name: string;
  modules: Array<{
    id: string;
    userId: string;
    name: string;
    latitude: number | null;
    longitude: number | null;
    radiusMiles: number | null;
    isPrimary: boolean | null;
  }>;
}
