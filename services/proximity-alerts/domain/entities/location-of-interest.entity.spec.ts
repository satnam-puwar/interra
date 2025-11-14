import { describe, it, expect } from 'vitest';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { LocationOfInterest, type LocationOfInterestAttributes } from './location-of-interest.entity';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
const actorId = new UUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

describe('LocationOfInterest entity', () => {
  it('creates a valid LOI and trims name', () => {
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const payload = {
      userId,
      name: '  Home  ',
      location: 'POINT(0 0)',
      radiusMeters: 250,
      enabled: true,
      // optional fields omitted
    };

    const loi = LocationOfInterest.create(payload, actorId, createdAt);

    expect(loi.loiId).toBeInstanceOf(UUID);
    expect(loi.userId).toEqual(userId);
    expect(loi.name).toBe('Home');
    expect(loi.location).toBe('POINT(0 0)');
    expect(loi.radiusMeters).toBe(250);
    expect(loi.enabled).toBe(true);
    expect(loi.createdAt).toEqual(createdAt);
    expect(loi.updatedAt.getTime()).toBeGreaterThanOrEqual(createdAt.getTime());
  });

  it('throws when name is empty or whitespace', () => {
    const payload = {
      userId,
      name: '   ',
      location: 'POINT(1 1)',
      radiusMeters: 100,
      enabled: true,
    };
    expect(() => LocationOfInterest.create(payload, actorId)).toThrow(BadValueError);
  });

  it('throws when radiusMeters <= 0', () => {
    const payload = {
      userId,
      name: 'Office',
      location: 'POINT(1 1)',
      radiusMeters: 0,
      enabled: true,
    };
    expect(() => LocationOfInterest.create(payload, actorId)).toThrow(BadValueError);
  });

  it('isEnabled reflects enable/disable transitions', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Park',
        location: 'POINT(0 0)',
        radiusMeters: 50,
        enabled: false,
      },
      actorId,
    );

    expect(loi.isEnabled()).toBe(false);
    const enabled = loi.enable(actorId);
    expect(enabled.isEnabled()).toBe(true);
    const disabled = enabled.disable(actorId);
    expect(disabled.isEnabled()).toBe(false);
  });

  it('isWithinEffectiveRadius returns true when distance <= radius', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Gym',
        location: 'POINT(0 0)',
        radiusMeters: 30,
        enabled: true,
      },
      actorId,
    );
    expect(loi.isWithinEffectiveRadius(30)).toBe(true);
    expect(loi.isWithinEffectiveRadius(10)).toBe(true);
    expect(loi.isWithinEffectiveRadius(31)).toBe(false);
  });

  it('update preserves createdAt and changes updatedAt', () => {
    const created = LocationOfInterest.create(
      {
        userId,
        name: 'Cafe',
        location: 'POINT(1 1)',
        radiusMeters: 20,
        enabled: true,
      },
      actorId,
    );

    const before = created.updatedAt;
    const updated = created.update({ name: 'New Cafe Name' }, actorId);

    expect(updated.name).toBe('New Cafe Name');
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });

  it('creates entity with all fields from repository data', () => {
    const loiId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const updatedAt = new Date('2024-01-02T00:00:00.000Z');
    const incidentTimestamp = new Date('2024-01-03T00:00:00.000Z');

    const attributes: LocationOfInterestAttributes = {
      userId,
      name: 'Test Location',
      description: 'Test Description',
      location: 'POINT(-122.4 37.8)',
      radiusMeters: 500,
      enabled: true,
      incidentCreationTimestamp: incidentTimestamp,
    };
    const metadata: EntityMetadata = {
      id: loiId,
      createdAt,
      updatedAt,
      createdBy: actorId,
      updatedBy: actorId,
    };
    const loi = new LocationOfInterest(attributes, metadata);

    expect(loi.loiId).toEqual(loiId);
    expect(loi.userId).toEqual(userId);
    expect(loi.name).toBe('Test Location');
    expect(loi.description).toBe('Test Description');
    expect(loi.location).toBe('POINT(-122.4 37.8)');
    expect(loi.radiusMeters).toBe(500);
    expect(loi.enabled).toBe(true);
    expect(loi.incidentCreationTimestamp).toEqual(incidentTimestamp);
    expect(loi.createdAt).toEqual(createdAt);
    expect(loi.updatedAt).toEqual(updatedAt);
  });

  it('handles optional fields as undefined when creating from repository data', () => {
    const loiId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const updatedAt = new Date('2024-01-02T00:00:00.000Z');

    const attributes: LocationOfInterestAttributes = {
      userId,
      name: 'Test Location',
      location: 'POINT(-122.4 37.8)',
      radiusMeters: 500,
      enabled: true,
    };
    const metadata: EntityMetadata = {
      id: loiId,
      createdAt,
      updatedAt,
      createdBy: actorId,
      updatedBy: actorId,
    };
    const loi = new LocationOfInterest(attributes, metadata);

    expect(loi.description).toBeUndefined();
    expect(loi.incidentCreationTimestamp).toBeUndefined();
  });

  it('update clears description when set to null', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Test',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
        description: 'Original description',
      },
      actorId,
    );

    expect(loi.description).toBe('Original description');

    const updated = loi.update({ description: null }, actorId);
    expect(updated.description).toBeUndefined();
  });

  it('update keeps existing description when undefined', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Test',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
        description: 'Original description',
      },
      actorId,
    );

    const updated = loi.update({ name: 'New Name' }, actorId);
    expect(updated.description).toBe('Original description');
  });

  it('update sets new description when provided', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Test',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
      },
      actorId,
    );

    const updated = loi.update({ description: 'New description' }, actorId);
    expect(updated.description).toBe('New description');
  });

  it('update handles incidentCreationTimestamp with three-state semantics', () => {
    const incidentTimestamp = new Date('2024-01-01T00:00:00.000Z');
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Test',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
        incidentCreationTimestamp: incidentTimestamp,
      },
      actorId,
    );

    // Keep existing when undefined
    const updated1 = loi.update({ name: 'New Name' }, actorId);
    expect(updated1.incidentCreationTimestamp).toEqual(incidentTimestamp);

    // Clear when null
    const updated2 = loi.update({ incidentCreationTimestamp: null }, actorId);
    expect(updated2.incidentCreationTimestamp).toBeUndefined();

    // Set new value
    const newTimestamp = new Date('2024-02-01T00:00:00.000Z');
    const updated3 = loi.update({ incidentCreationTimestamp: newTimestamp }, actorId);
    expect(updated3.incidentCreationTimestamp).toEqual(newTimestamp);
  });

  it('toPlainObject converts entity to plain object with string UUIDs', () => {
    const loiId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const incidentTimestamp = new Date('2024-01-01T00:00:00.000Z');
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const updatedAt = new Date('2024-01-02T00:00:00.000Z');

    const attributes: LocationOfInterestAttributes = {
      userId,
      name: 'Test Location',
      description: 'Test Description',
      location: 'POINT(-122.4 37.8)',
      radiusMeters: 500,
      enabled: true,
      incidentCreationTimestamp: incidentTimestamp,
    };
    const metadata: EntityMetadata = {
      id: loiId,
      createdAt,
      updatedAt,
      createdBy: actorId,
      updatedBy: actorId,
    };
    const loi = new LocationOfInterest(attributes, metadata);

    const plain = loi.toPlainObject();

    expect(plain.loiId).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(plain.userId).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    expect(plain.name).toBe('Test Location');
    expect(plain.description).toBe('Test Description');
    expect(plain.location).toBe('POINT(-122.4 37.8)');
    expect(plain.radiusMeters).toBe(500);
    expect(plain.enabled).toBe(true);
    expect(plain.incidentCreationTimestamp).toEqual(incidentTimestamp);
    expect(plain.createdAt).toEqual(createdAt);
    expect(plain.updatedAt).toEqual(updatedAt);
  });

  it('toPlainObject handles undefined optional fields', () => {
    const loi = LocationOfInterest.create(
      {
        userId,
        name: 'Test',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
      },
      actorId,
    );

    const plain = loi.toPlainObject();
    expect(plain.description).toBeUndefined();
    expect(plain.incidentCreationTimestamp).toBeUndefined();
  });
});
