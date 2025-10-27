import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ReverseGeofenceIndex } from './reverse-geofence-index.entity';

describe('ReverseGeofenceIndex entity', () => {
  it('fromRepository constructs and toPlainObject maps UUIDs to strings', () => {
    const incidentId = new UUID('11111111-1111-4111-8111-111111111111');
    const loiId = new UUID('22222222-2222-4222-8222-222222222222');
    const userId = new UUID('33333333-3333-4333-8333-333333333333');
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const updatedAt = new Date('2024-01-01T00:10:00.000Z');

    const rgi = ReverseGeofenceIndex.fromRepository({
      incidentId,
      loiId,
      userId,
      distanceMeters: 42,
      incidentCreationTimestamp: null,
      createdAt,
      updatedAt,
    });

    const plain = rgi.toPlainObject();
    expect(plain).toEqual({
      incidentId: incidentId.attributes.value,
      loiId: loiId.attributes.value,
      userId: userId.attributes.value,
      distanceMeters: 42,
      incidentCreationTimestamp: null,
      createdAt,
      updatedAt,
    });
  });
});
