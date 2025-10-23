import { describe, it, expect } from 'vitest';
import { Value } from '@sinclair/typebox/value';
import {
  positionSchema,
  pointSchema,
  lineStringSchema,
  polygonSchema,
  multiPointSchema,
  multiLineStringSchema,
  multiPolygonSchema,
  geometrySchema,
} from './geojson-schema';

describe('GeoJSON Schemas', () => {
  describe('positionSchema', () => {
    it('should validate a 2D position [longitude, latitude]', () => {
      const position = [-122.4194, 37.7749];
      expect(Value.Check(positionSchema, position)).toBe(true);
    });

    it('should validate a 3D position [longitude, latitude, altitude]', () => {
      const position = [-122.4194, 37.7749, 100];
      expect(Value.Check(positionSchema, position)).toBe(true);
    });

    it('should reject position with less than 2 coordinates', () => {
      const position = [-122.4194];
      expect(Value.Check(positionSchema, position)).toBe(false);
    });

    it('should reject position with more than 3 coordinates', () => {
      const position = [-122.4194, 37.7749, 100, 50];
      expect(Value.Check(positionSchema, position)).toBe(false);
    });
  });

  describe('pointSchema', () => {
    it('should validate a valid Point geometry', () => {
      const point = {
        type: 'Point',
        coordinates: [-122.4194, 37.7749],
      };
      expect(Value.Check(pointSchema, point)).toBe(true);
    });

    it('should validate a Point with optional bbox', () => {
      const point = {
        type: 'Point',
        coordinates: [-122.4194, 37.7749],
        bbox: [-122.5, 37.7, -122.3, 37.8],
      };
      expect(Value.Check(pointSchema, point)).toBe(true);
    });

    it('should reject Point with wrong type', () => {
      const point = {
        type: 'LineString',
        coordinates: [-122.4194, 37.7749],
      };
      expect(Value.Check(pointSchema, point)).toBe(false);
    });

    it('should reject Point with invalid coordinates', () => {
      const point = {
        type: 'Point',
        coordinates: [-122.4194],
      };
      expect(Value.Check(pointSchema, point)).toBe(false);
    });
  });

  describe('lineStringSchema', () => {
    it('should validate a valid LineString geometry', () => {
      const lineString = {
        type: 'LineString',
        coordinates: [
          [-122.4194, 37.7749],
          [-122.4184, 37.7739],
        ],
      };
      expect(Value.Check(lineStringSchema, lineString)).toBe(true);
    });

    it('should reject LineString with less than 2 positions', () => {
      const lineString = {
        type: 'LineString',
        coordinates: [[-122.4194, 37.7749]],
      };
      expect(Value.Check(lineStringSchema, lineString)).toBe(false);
    });
  });

  describe('polygonSchema', () => {
    it('should validate a valid Polygon geometry', () => {
      const polygon = {
        type: 'Polygon',
        coordinates: [
          [
            [-122.4194, 37.7749],
            [-122.4184, 37.7749],
            [-122.4184, 37.7739],
            [-122.4194, 37.7749],
          ],
        ],
      };
      expect(Value.Check(polygonSchema, polygon)).toBe(true);
    });

    it('should reject Polygon with LinearRing having less than 4 positions', () => {
      const polygon = {
        type: 'Polygon',
        coordinates: [
          [
            [-122.4194, 37.7749],
            [-122.4184, 37.7749],
            [-122.4194, 37.7749],
          ],
        ],
      };
      expect(Value.Check(polygonSchema, polygon)).toBe(false);
    });
  });

  describe('multiPointSchema', () => {
    it('should validate a valid MultiPoint geometry', () => {
      const multiPoint = {
        type: 'MultiPoint',
        coordinates: [
          [-122.4194, 37.7749],
          [-122.4184, 37.7739],
        ],
      };
      expect(Value.Check(multiPointSchema, multiPoint)).toBe(true);
    });
  });

  describe('multiLineStringSchema', () => {
    it('should validate a valid MultiLineString geometry', () => {
      const multiLineString = {
        type: 'MultiLineString',
        coordinates: [
          [
            [-122.4194, 37.7749],
            [-122.4184, 37.7739],
          ],
          [
            [-122.5, 37.8],
            [-122.6, 37.9],
          ],
        ],
      };
      expect(Value.Check(multiLineStringSchema, multiLineString)).toBe(true);
    });
  });

  describe('multiPolygonSchema', () => {
    it('should validate a valid MultiPolygon geometry', () => {
      const multiPolygon = {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [-122.4194, 37.7749],
              [-122.4184, 37.7749],
              [-122.4184, 37.7739],
              [-122.4194, 37.7749],
            ],
          ],
        ],
      };
      expect(Value.Check(multiPolygonSchema, multiPolygon)).toBe(true);
    });
  });

  describe('geometrySchema', () => {
    it('should validate a Point geometry', () => {
      const point = {
        type: 'Point',
        coordinates: [-122.4194, 37.7749],
      };
      expect(Value.Check(geometrySchema, point)).toBe(true);
    });

    it('should validate a LineString geometry', () => {
      const lineString = {
        type: 'LineString',
        coordinates: [
          [-122.4194, 37.7749],
          [-122.4184, 37.7739],
        ],
      };
      expect(Value.Check(geometrySchema, lineString)).toBe(true);
    });

    it('should validate a Polygon geometry', () => {
      const polygon = {
        type: 'Polygon',
        coordinates: [
          [
            [-122.4194, 37.7749],
            [-122.4184, 37.7749],
            [-122.4184, 37.7739],
            [-122.4194, 37.7749],
          ],
        ],
      };
      expect(Value.Check(geometrySchema, polygon)).toBe(true);
    });

    it('should reject invalid geometry type', () => {
      const invalid = {
        type: 'InvalidGeometry',
        coordinates: [-122.4194, 37.7749],
      };
      expect(Value.Check(geometrySchema, invalid)).toBe(false);
    });
  });
});
