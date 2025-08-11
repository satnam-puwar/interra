import { Entity } from '@intterra/shared-domain/entities';

export interface LocationAttributes {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
}


export class Location extends Entity<LocationAttributes> {

  renameLocation(newName: string): void {
    this.attributes.name = newName;
  }

  updateLocationDetails(
    name: string,
    address: string,
    latitude: number,
    longitude: number,
    radiusMiles: number,
  ): void {
    this.attributes.name = name;
    this.attributes.address = address;
    this.attributes.latitude = latitude;
    this.attributes.longitude = longitude;
    this.attributes.radiusMiles = radiusMiles;
  }
}
