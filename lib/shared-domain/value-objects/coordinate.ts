import type { ValueObjectAttributes } from './value-object';
import { ValueObject } from './value-object';

export type Wkid = 4326 | 3857;

interface CoordinateAttributes extends ValueObjectAttributes {
  x: number; // EPSG:3857 meters
  y: number; // EPSG:3857 meters
  lat: number; // EPSG:4326 degrees
  lon: number; // EPSG:4326 degrees
  wkid: Wkid;
}

type XYInput = { x: number; y: number };
type LatLonInput = { lat: number; lon: number };
type CoordinateInput = XYInput | LatLonInput;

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
  constructor(input: CoordinateInput, wkid: Wkid = 4326) {
    let attrs: CoordinateAttributes;

    if (wkid === 4326) {
      if (!('lat' in input && 'lon' in input)) {
        throw new Error('WKID 4326 requires { lat, lon } input');
      }
      const { lat, lon } = input as LatLonInput;
      Coordinate.assertLatLon(lat, lon);
      const { x, y } = Coordinate.latLonToWebMercator(lon, lat);
      attrs = { x, y, lat, lon, wkid };
    } else {
      // wkid === 3857
      if (!('x' in input && 'y' in input)) {
        throw new Error('WKID 3857 requires { x, y } input');
      }
      const { x, y } = input as XYInput;
      // no strict range check for meters, but ensure numbers
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid x/y values');
      const { lon, lat } = Coordinate.webMercatorToLatLon(x, y);
      Coordinate.assertLatLon(lat, lon);
      attrs = { x, y, lat, lon, wkid };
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

  get wkid(): Wkid {
    return this.attributes.wkid;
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

  private static assertLatLon(lat: number, lon: number): void {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error('Invalid lat/lon values');
    }
    if (lat < -90 || lat > 90) throw new Error('Latitude must be between -90 and 90');
    if (lon < -180 || lon > 180) throw new Error('Longitude must be between -180 and 180');
  }
}
