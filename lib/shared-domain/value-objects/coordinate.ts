import type { ValueObjectAttributes } from './value-object';
import { ValueObject } from './value-object';
import { BadValueError } from '@intterra/errors';

export type Wkid = 4326 | 3857;

interface CoordinateAttributes extends ValueObjectAttributes {
  x: number; // EPSG:3857 meters
  y: number; // EPSG:3857 meters
  lat: number; // EPSG:4326 degrees
  lon: number; // EPSG:4326 degrees
}

export type XYInput = {
  wkid: 3857;
  coordinate: { x: number; y: number };
};

export type LatLonInput = {
  wkid: 4326;
  coordinate: { lat: number; lon: number };
};

export type CoordinateInput = XYInput | LatLonInput;
/**
 * Coordinate value object supporting EPSG:4326 (lat/lon) and EPSG:3857 (Web Mercator x/y)
 *
 * Construction rules:
 * - If wkid is 4326 (default) the constructor expects { lat, lon }.
 * - If wkid is 3857 the constructor expects { x, y }.
 *
 * The instance stores both representations and provides helpers to retrieve either form.
 */
export class Coordinate extends ValueObject<CoordinateAttributes> {
  constructor(input: CoordinateInput) {
    let attrs: CoordinateAttributes;

    if (input.wkid === 4326) {
      const { lat, lon } = input.coordinate;
      Coordinate.assertLatLon(lat, lon, true);
      const { x, y } = Coordinate.latLonToWebMercator(lon, lat);
      attrs = { x, y, lat, lon };
    } else {
      const { x, y } = input.coordinate;
      // no strict range check for meters, but ensure numbers
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid x/y values');
      const { lon, lat } = Coordinate.webMercatorToLatLon(x, y);
      Coordinate.assertLatLon(lat, lon);
      attrs = { x, y, lat, lon };
    }

    super(attrs);
  }

  // Read-only accessors
  get x(): number {
    return this.attributes.x;
  }

  get y(): number {
    return this.attributes.y;
  }

  get lat(): number {
    return this.attributes.lat;
  }

  get lon(): number {
    return this.attributes.lon;
  }

  /**
   * Return lat/lon in EPSG:4326 degrees
   */
  toLatLon(): { lat: number; lon: number } {
    return { lat: this.lat, lon: this.lon };
  }

  /**
   * Return x/y in EPSG:3857 meters
   */
  toXY(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /**
   * Create a Coordinate from a WKT POINT string.
   *
   * Supports both:
   * - "POINT(lon lat)"
   * - "SRID=4326;POINT(lon lat)"
   *
   * @param pointWkt - WKT string representing a POINT
   * @returns Coordinate instance with validated lat/lon
   * @throws BadValueError if the WKT format is invalid or coordinates are invalid
   */
  static fromWkt(pointWkt: string): Coordinate {
    const trimmed = pointWkt.trim();
    const pointPart = trimmed.toUpperCase().startsWith('SRID=')
      ? trimmed.substring(trimmed.toUpperCase().indexOf('POINT'))
      : trimmed;

    const match = /^POINT\(\s*([-+]?\d+(\.\d+)?)\s+([-+]?\d+(\.\d+)?)\s*\)$/i.exec(pointPart);
    if (!match) {
      throw new BadValueError('Invalid point WKT format. Expected POINT(lon lat) or SRID=4326;POINT(lon lat)');
    }

    const lon = Number(match[1]);
    const lat = Number(match[3]);

    try {
      // Reuse constructor validation via assertLatLon
      return new Coordinate({ wkid: 4326, coordinate: { lat, lon } });
    } catch (error) {
      // Convert constructor's Error to BadValueError for consistency
      if (error instanceof Error) {
        throw new BadValueError(`Invalid coordinates in point WKT: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Convert lon/lat (degrees) to Web Mercator meters (EPSG:3857)
   * Uses standard spherical Mercator approximation (EPSG:3857)
   */
  private static latLonToWebMercator(lon: number, lat: number): { x: number; y: number } {
    // clamp latitude to mercator bounds
    const maxLat = 85.0511287798066;
    const clampedLat = Math.max(Math.min(lat, maxLat), -maxLat);

    const x = (lon * 20037508.34) / 180.0;
    const y = ((Math.log(Math.tan(((90 + clampedLat) * Math.PI) / 360.0)) / (Math.PI / 180.0)) * 20037508.34) / 180.0;

    return { x, y };
  }

  /**
   * Convert Web Mercator meters (EPSG:3857) to lon/lat degrees (EPSG:4326)
   */
  private static webMercatorToLatLon(x: number, y: number): { lon: number; lat: number } {
    const lon = (x / 20037508.34) * 180.0;
    let lat = (y / 20037508.34) * 180.0;
    lat = (180.0 / Math.PI) * (2.0 * Math.atan(Math.exp((lat * Math.PI) / 180.0)) - Math.PI / 2.0);
    return { lon, lat };
  }

  private static assertLatLon(lat: number, lon: number, strict = false): void {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error('Invalid lat/lon values');
    }
    const maxLat = strict ? 85.0511287798066 : 90;
    if (lat < -maxLat || lat > maxLat) {
      throw new Error(`Latitude must be between -${maxLat} and ${maxLat}`);
    }
    if (lon < -180 || lon > 180) throw new Error('Longitude must be between -180 and 180');
  }
}
