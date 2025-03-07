import { ValueObject } from './value-object';

interface CoordinateProps {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

type CoordinateInput =
  | { x: number; y: number }
  | { lat: number; lon: number };

export class Coordinate extends ValueObject<CoordinateProps> {
  get x(): number {
    return this.props.x;
  }

  get y(): number {
    return this.props.y;
  }

  // Alias for x
  get lat(): number {
    return this.props.lat;
  }

  // Alias for y
  get lon(): number {
    return this.props.lon;
  }

  constructor(input: CoordinateInput) {
    let props: CoordinateProps;

    if ('x' in input && 'y' in input) {
      props = {
        x: input.x,
        y: input.y,
        lat: input.x, // TODO: Convert x to lat
        lon: input.y, // TODO: Convert y to lon
      };
    } else if ('lat' in input && 'lon' in input) {
      props = {
        x: input.lat, // TODO: Convert lat to x
        y: input.lon, // TODO: Convert lon to y
        lat: input.lat,
        lon: input.lon,
      };
    } else {
      throw new Error('Invalid coordinate input. Provide either { x, y } or { lat, lon }.');
    }

    super(props);
  }
}