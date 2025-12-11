import { describe, it, expect } from 'vitest';
import { Coordinate } from './coordinate';
import { BadValueError } from '@intterra/errors';

describe('Coordinate', () => {
  it('should create from lat and lon (default WKID=4326) and expose XY', () => {
    const coord = new Coordinate({ wkid: 4326, coordinate: { lat: 10, lon: 20 } });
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

    const coord = new Coordinate({ wkid: 3857, coordinate: { x, y } });
    expect(coord.x).toBeCloseTo(x, 6);
    expect(coord.y).toBeCloseTo(y, 6);
    const ll = coord.toLatLon();
    expect(ll.lat).toBeCloseTo(lat, 6);
    expect(ll.lon).toBeCloseTo(lon, 6);
  });

  describe('fromWkt', () => {
    it('should parse POINT(lon lat) format', () => {
      const coord = Coordinate.fromWkt('POINT(-122.4194 37.7749)');
      expect(coord.lon).toBe(-122.4194);
      expect(coord.lat).toBe(37.7749);
    });

    it('should parse SRID=4326;POINT(lon lat) format', () => {
      const coord = Coordinate.fromWkt('SRID=4326;POINT(-73.9851 40.7589)');
      expect(coord.lon).toBe(-73.9851);
      expect(coord.lat).toBe(40.7589);
    });

    it('should handle whitespace in POINT format', () => {
      const coord = Coordinate.fromWkt('POINT(  -122.4194   37.7749  )');
      expect(coord.lon).toBe(-122.4194);
      expect(coord.lat).toBe(37.7749);
    });

    it('should throw BadValueError for invalid WKT format', () => {
      expect(() => Coordinate.fromWkt('INVALID')).toThrow(BadValueError);
      expect(() => Coordinate.fromWkt('INVALID')).toThrow('Invalid point WKT format');
    });

    it('should throw BadValueError for non-finite coordinates', () => {
      expect(() => Coordinate.fromWkt('POINT(Infinity NaN)')).toThrow(BadValueError);
      expect(() => Coordinate.fromWkt('POINT(Infinity NaN)')).toThrow('Invalid point WKT format');
    });

    it('should validate coordinates through Coordinate constructor', () => {
      // Coordinate constructor will validate lat/lon ranges
      expect(() => Coordinate.fromWkt('POINT(0 100)')).toThrow(); // lat > 90
      expect(() => Coordinate.fromWkt('POINT(200 0)')).toThrow(); // lon > 180
    });
  });
});
