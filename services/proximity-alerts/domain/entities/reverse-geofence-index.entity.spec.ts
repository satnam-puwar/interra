import { describe, it, expect } from 'vitest';
import { ReverseGeofenceIndex } from './reverse-geofence-index.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('ReverseGeofenceIndex entity', () => {
  it('fromRepository populates fields and leaves timestamp undefined when not provided', () => {
    const incidentId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const loiId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    const userId = new UUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const updatedAt = new Date('2024-01-02T00:00:00.000Z');

    const rgi = ReverseGeofenceIndex.fromRepository({
      incidentId,
      loiId,
      userId,
      distanceMeters: 123,
      createdAt,
      updatedAt,
    });

    expect(rgi.incidentId).toEqual(incidentId);
    expect(rgi.loiId).toEqual(loiId);
    expect(rgi.userId).toEqual(userId);
    expect(rgi.distanceMeters).toBe(123);
    expect(rgi.createdAt).toEqual(createdAt);
    expect(rgi.updatedAt).toEqual(updatedAt);
    expect(rgi.incidentCreationTimestamp).toBeUndefined();
  });

  it('toPlainObject returns string UUIDs and preserves provided timestamp', () => {
    const incidentId = new UUID('11111111-1111-4111-8111-111111111111');
    const loiId = new UUID('22222222-2222-4222-8222-222222222222');
    const userId = new UUID('33333333-3333-4333-8333-333333333333');
    const createdAt = new Date('2024-02-01T00:00:00.000Z');
    const updatedAt = new Date('2024-02-02T00:00:00.000Z');
    const ts = new Date('2024-01-15T12:00:00.000Z');

    const rgi = ReverseGeofenceIndex.fromRepository({
      incidentId,
      loiId,
      userId,
      distanceMeters: 45,
      incidentCreationTimestamp: ts,
      createdAt,
      updatedAt,
    });

    const plain = rgi.toPlainObject();
    expect(plain.incidentId).toBe('11111111-1111-4111-8111-111111111111');
    expect(plain.loiId).toBe('22222222-2222-4222-8222-222222222222');
    expect(plain.userId).toBe('33333333-3333-4333-8333-333333333333');
    expect(plain.distanceMeters).toBe(45);
    expect(plain.incidentCreationTimestamp).toEqual(ts);
    expect(plain.createdAt).toEqual(createdAt);
    expect(plain.updatedAt).toEqual(updatedAt);
  });

  it('fromRepository throws BadValueError for negative distanceMeters', () => {
    const incidentId = new UUID('44444444-4444-4444-8444-444444444444');
    const loiId = new UUID('55555555-5555-4555-8555-555555555555');
    const userId = new UUID('66666666-6666-4666-8666-666666666666');
    const createdAt = new Date('2024-03-01T00:00:00.000Z');
    const updatedAt = new Date('2024-03-02T00:00:00.000Z');

    expect(() =>
      ReverseGeofenceIndex.fromRepository({
        incidentId,
        loiId,
        userId,
        distanceMeters: -1,
        createdAt,
        updatedAt,
      }),
    ).toThrowError(BadValueError);
  });

  it('fromRepository maps incidentCreationTimestamp null to undefined', () => {
    const incidentId = new UUID('77777777-7777-4777-8777-777777777777');
    const loiId = new UUID('88888888-8888-4888-8888-888888888888');
    const userId = new UUID('99999999-9999-4999-8999-999999999999');
    const createdAt = new Date('2024-04-01T00:00:00.000Z');
    const updatedAt = new Date('2024-04-02T00:00:00.000Z');

    const rgi = ReverseGeofenceIndex.fromRepository({
      incidentId,
      loiId,
      userId,
      distanceMeters: 10,
      incidentCreationTimestamp: null,
      createdAt,
      updatedAt,
    });

    expect(rgi.incidentCreationTimestamp).toBeUndefined();
  });

  it('fromRepository accepts distanceMeters = 0', () => {
    const incidentId = new UUID('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
    const loiId = new UUID('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff');
    const userId = new UUID('cccccccc-dddd-4eee-8fff-000000000000');
    const createdAt = new Date('2024-05-01T00:00:00.000Z');
    const updatedAt = new Date('2024-05-02T00:00:00.000Z');

    const rgi = ReverseGeofenceIndex.fromRepository({
      incidentId,
      loiId,
      userId,
      distanceMeters: 0,
      createdAt,
      updatedAt,
    });

    expect(rgi.distanceMeters).toBe(0);
  });
});
