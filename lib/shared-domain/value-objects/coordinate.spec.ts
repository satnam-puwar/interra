import { describe, it, expect } from 'vitest';
import { Coordinate } from './coordinate';

describe('Coordinate', () => {
  it('should create from lat and lon (default WKID=4326) and expose XY', () => {
    const coord = new Coordinate({ lat: 10, lon: 20 });
    expect(coord.lat).toBe(10);
    expect(coord.lon).toBe(20);
    // XY should be available and finite
    const xy = coord.toXY();
    expect(Number.isFinite(xy.x)).toBe(true);
    expect(Number.isFinite(xy.y)).toBe(true);
    // toLatLon should return original
    const ll = coord.toLatLon();
    expect(ll.lat).toBeCloseTo(10, 8);
    expect(ll.lon).toBeCloseTo(20, 8);
  });

  it('should create from x and y when WKID=3857 and expose lat/lon', () => {
    // compute x/y for a known lat/lon using same formulas
    const lat = 50;
    const lon = 60;
    const x = (lon * 20037508.34) / 180.0;
    const clampedLat = Math.max(Math.min(lat, 85.0511287798066), -85.0511287798066);
    const y = ((Math.log(Math.tan(((90 + clampedLat) * Math.PI) / 360.0)) / (Math.PI / 180.0)) * 20037508.34) / 180.0;

    const coord = new Coordinate({ x, y }, 3857);
    expect(coord.x).toBeCloseTo(x, 6);
    expect(coord.y).toBeCloseTo(y, 6);
    const ll = coord.toLatLon();
    expect(ll.lat).toBeCloseTo(lat, 6);
    expect(ll.lon).toBeCloseTo(lon, 6);
  });

  it('should throw when input does not match wkid expectation', () => {
    // default wkid is 4326 so passing x/y should throw
    expect(() => new Coordinate({ x: 1, y: 2 })).toThrow();
    // passing lat/lon but wkid=3857 should throw
    expect(() => new Coordinate({ lat: 1, lon: 2 }, 3857)).toThrow();
  });
});
