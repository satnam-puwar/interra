import type { Coordinate } from '@intterra/shared-domain/value-objects/coordinate';

// TODO: example of a domain service. don't use. not validated
export class DistanceCalculator {
  // Calculates the distance between two coordinates in kilometers.
  public static calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    const EARTH_RADIUS = 6371; // Earth's radius in kilometers
    const latDistance = DistanceCalculator.degreesToRadians(coord2.lat - coord1.lat);
    const lonDistance = DistanceCalculator.degreesToRadians(coord2.lon - coord1.lon);

    const a = Math.sin(latDistance / 2) ** 2 +
      Math.cos(DistanceCalculator.degreesToRadians(coord1.lat)) *
      Math.cos(DistanceCalculator.degreesToRadians(coord2.lat)) *
      Math.sin(lonDistance / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS * c;
  }

  private static degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
}
