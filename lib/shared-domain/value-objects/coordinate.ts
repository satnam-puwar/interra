import type { ValueObjectAttributes } from './value-object';
import { ValueObject } from './value-object';

interface CoordinateAttributes extends ValueObjectAttributes {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

type CoordinateInput = { x: number; y: number } | { lat: number; lon: number };

export class Coordinate extends ValueObject<CoordinateAttributes> {
  get x(): number {
    return this.attributes.x;
  }

  get y(): number {
    return this.attributes.y;
  }

  // Alias for x
  get lat(): number {
    return this.attributes.lat;
  }

  // Alias for y
  get lon(): number {
    return this.attributes.lon;
  }

  constructor(input: CoordinateInput) {
    let attributes: CoordinateAttributes;

    if ('x' in input && 'y' in input) {
      attributes = {
        x: input.x,
        y: input.y,
        lat: input.x, // TODO: Convert x to lat
        lon: input.y, // TODO: Convert y to lon
      };
    } else if ('lat' in input && 'lon' in input) {
      attributes = {
        x: input.lat, // TODO: Convert lat to x
        y: input.lon, // TODO: Convert lon to y
        lat: input.lat,
        lon: input.lon,
      };
    } else {
      throw new Error('Invalid coordinate input. Provide either { x, y } or { lat, lon }.');
    }

    super(attributes);
  }
}
