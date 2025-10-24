import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { describe, expect, it } from 'vitest';
import { UserLocationUpdate } from './user-location-update';

describe('UserLocationUpdate', () => {
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const validLat = 45.5231;
  const validLon = -122.6765;

  describe('create', () => {
    it('should create a valid location update with all fields', () => {
      const timestamp = Date.now();
      const metadata = { deviceId: 'test-device', appVersion: '1.0.0' };

      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
        timestamp,
        metadata,
      });

      expect(update.attributes.userId).toBe(validUserId);
      expect(update.attributes.lat).toBe(validLat);
      expect(update.attributes.lon).toBe(validLon);
      expect(update.attributes.metadata).toEqual(metadata);
    });

    it('should create a valid location update without optional fields', () => {
      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
      });

      expect(update.attributes.userId).toBe(validUserId);
      expect(update.attributes.lat).toBe(validLat);
      expect(update.attributes.lon).toBe(validLon);
      expect(update.attributes.metadata).toBeUndefined();
    });

    describe('userId validation', () => {
      it('should throw BadValueError for invalid UUID format', () => {
        expect(() => new UUID('invalid-uuid')).toThrow(BadValueError);
      });
    });

    describe('latitude validation', () => {
      it('should accept valid latitude at minimum boundary', () => {
        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: -90,
          lon: validLon,
        });

        expect(update.attributes.lat).toBe(-90);
      });

      it('should accept valid latitude at maximum boundary', () => {
        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: 90,
          lon: validLon,
        });

        expect(update.attributes.lat).toBe(90);
      });

      it('should throw BadValueError for latitude below minimum', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: -90.0001,
            lon: validLon,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for latitude above maximum', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: 90.0001,
            lon: validLon,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for NaN latitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: Number.NaN,
            lon: validLon,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for Infinity latitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: Infinity,
            lon: validLon,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for negative Infinity latitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: -Infinity,
            lon: validLon,
          }),
        ).toThrow(BadValueError);
      });
    });

    describe('longitude validation', () => {
      it('should accept valid longitude at minimum boundary', () => {
        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: -180,
        });

        expect(update.attributes.lon).toBe(-180);
      });

      it('should accept valid longitude at maximum boundary', () => {
        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: 180,
        });

        expect(update.attributes.lon).toBe(180);
      });

      it('should throw BadValueError for longitude below minimum', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: -180.0001,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for longitude above maximum', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: 180.0001,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for NaN longitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: Number.NaN,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for Infinity longitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: Infinity,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for negative Infinity longitude', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: -Infinity,
          }),
        ).toThrow(BadValueError);
      });
    });

    describe('timestamp validation', () => {
      it('should reject null timestamp', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: validLon,
            timestamp: null as any,
          }),
        ).toThrow(BadValueError);
      });

      it('should accept a valid timestamp within allowed range', () => {
        const timestamp = Date.now() - 1000 * 60; // 1 minute ago

        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: validLon,
          timestamp,
        });

        expect(update.getTimestamp()).toBe(timestamp);
      });

      it('should throw BadValueError for timestamp too far in the future', () => {
        const timestamp = Date.now() + 1000 * 60 * 10; // 10 minutes in future

        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: validLon,
            timestamp,
          }),
        ).toThrow(BadValueError);
      });

      it('should throw BadValueError for timestamp too far in the past', () => {
        const timestamp = Date.now() - 1000 * 60 * 60 * 25; // 25 hours ago

        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: validLon,
            timestamp,
          }),
        ).toThrow(BadValueError);
      });

      it('should accept timestamp exactly at max future offset', () => {
        // 5 minutes = 300000ms
        const timestamp = Date.now() + 300000;

        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: validLon,
          timestamp,
        });

        expect(update.getTimestamp()).toBe(timestamp);
      });

      it('should accept timestamp exactly at max past offset', () => {
        // 24 hours = 86400000ms
        const timestamp = Date.now() - 86400000;

        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: validLon,
          timestamp,
        });

        expect(update.getTimestamp()).toBe(timestamp);
      });
    });

    describe('metadata validation', () => {
      it('should accept valid metadata object', () => {
        const metadata = {
          deviceId: 'device-123',
          appVersion: '2.1.0',
          platform: 'iOS',
          accuracy: 10.5,
        };

        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: validLon,
          metadata,
        });

        expect(update.attributes.metadata).toEqual(metadata);
      });

      it('should accept empty metadata object', () => {
        const update = UserLocationUpdate.create({
          userId: validUserId,
          lat: validLat,
          lon: validLon,
          metadata: {},
        });

        expect(update.attributes.metadata).toEqual({});
      });

      it('should reject array metadata', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: validLon,
            metadata: [] as any,
          }),
        ).toThrow(BadValueError);
      });

      it('should reject non-object metadata', () => {
        expect(() =>
          UserLocationUpdate.create({
            userId: validUserId,
            lat: validLat,
            lon: validLon,
            metadata: 'invalid' as any,
          }),
        ).toThrow(BadValueError);
      });
    });
  });

  describe('getTimestamp', () => {
    it('should return client timestamp when provided', () => {
      const clientTimestamp = Date.now() - 1000 * 30; // 30 seconds ago

      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
        timestamp: clientTimestamp,
      });

      expect(update.getTimestamp()).toBe(clientTimestamp);
    });

    it('should return server timestamp when client timestamp not provided', () => {
      const beforeCreation = Date.now();

      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
      });

      const afterCreation = Date.now();
      const timestamp = update.getTimestamp();

      // Server timestamp should be between before and after creation
      expect(timestamp).toBeGreaterThanOrEqual(beforeCreation);
      expect(timestamp).toBeLessThanOrEqual(afterCreation);
    });
  });

  describe('getTimestampSource', () => {
    it('should return "client" when timestamp provided', () => {
      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
        timestamp: Date.now(),
      });

      expect(update.getTimestampSource()).toBe('client');
    });

    it('should return "server" when timestamp not provided', () => {
      const update = UserLocationUpdate.create({
        userId: validUserId,
        lat: validLat,
        lon: validLon,
      });

      expect(update.getTimestampSource()).toBe('server');
    });
  });
});
