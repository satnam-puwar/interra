import { describe, it, expect } from 'vitest';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { LocationOfInterest } from './location-of-interest.entity';

const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

describe('LocationOfInterest entity', () => {
  it('creates a valid LOI and trims name', () => {
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const payload = {
      userId,
      name: '  Home  ',
      // location omitted to use default
      radiusMeters: 250,
      enabled: true,
      // optional fields omitted
    };

    const loi = LocationOfInterest.create(payload, createdAt);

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
    expect(() => LocationOfInterest.create(payload)).toThrow(BadValueError);
  });

  it('throws when radiusMeters <= 0', () => {
    const payload = {
      userId,
      name: 'Office',
      location: 'POINT(1 1)',
      radiusMeters: 0,
      enabled: true,
    };
    expect(() => LocationOfInterest.create(payload)).toThrow(BadValueError);
  });

  it('isEnabled reflects enable/disable transitions', () => {
    const loi = LocationOfInterest.create({
      userId,
      name: 'Park',
      location: 'POINT(0 0)',
      radiusMeters: 50,
      enabled: false,
    });

    expect(loi.isEnabled()).toBe(false);
    const enabled = loi.enable();
    expect(enabled.isEnabled()).toBe(true);
    const disabled = enabled.disable();
    expect(disabled.isEnabled()).toBe(false);
  });

  it('isWithinEffectiveRadius returns true when distance <= radius', () => {
    const loi = LocationOfInterest.create({
      userId,
      name: 'Gym',
      location: 'POINT(0 0)',
      radiusMeters: 30,
      enabled: true,
    });
    expect(loi.isWithinEffectiveRadius(30)).toBe(true);
    expect(loi.isWithinEffectiveRadius(10)).toBe(true);
    expect(loi.isWithinEffectiveRadius(31)).toBe(false);
  });

  it('update preserves createdAt and changes updatedAt', () => {
    const created = LocationOfInterest.create({
      userId,
      name: 'Cafe',
      location: 'POINT(1 1)',
      radiusMeters: 20,
      enabled: true,
    });

    const before = created.updatedAt;
    const updated = created.update({ name: 'New Cafe Name' });

    expect(updated.name).toBe('New Cafe Name');
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });
});
