import { describe, it, expect } from 'vitest';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Incident } from './incident.entity';

// Minimal test doubles for payloads
const tenantId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

describe('Incident entity', () => {
  it('creates a valid incident and trims name', () => {
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const payload = {
      tenantId,
      name: '  Fire near river  ',
      // location omitted to trigger default fallback
      radiusMeters: 500,
      status: 'active' as const,
      // other optional fields omitted
      metadata: { severity: 'high' },
    };

    const inc = Incident.create(payload, createdAt);

    expect(inc.incidentId).toBeInstanceOf(UUID);
    expect(inc.tenantId).toEqual(tenantId);
    expect(inc.name).toBe('Fire near river');
    // default fallback when location unspecified
    expect(inc.location).toBe('POINT(0 0)');
    expect(inc.radiusMeters).toBe(500);
    expect(inc.status).toBe('active');
    expect(inc.createdAt).toEqual(createdAt);
    expect(inc.updatedAt.getTime()).toBeGreaterThanOrEqual(createdAt.getTime());
  });

  it('throws when name is empty or whitespace', () => {
    const payload = {
      tenantId,
      name: '   ',
      location: 'POINT(1 1)',
      radiusMeters: 100,
      status: 'active' as const,
    };
    expect(() => Incident.create(payload)).toThrow(BadValueError);
  });

  it('throws when radiusMeters <= 0', () => {
    const payload = {
      tenantId,
      name: 'Test',
      location: 'POINT(1 1)',
      radiusMeters: 0,
      status: 'inactive' as const,
    };
    expect(() => Incident.create(payload)).toThrow(BadValueError);
  });

  it('isActive reflects status and endedAt', () => {
    const base = Incident.fromRepository({
      incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
      tenantId,
      name: 'Test',
      location: 'POINT(0 0)',
      radiusMeters: 100,
      status: 'active',
      incidentCreationTimestamp: new Date(Date.now() - 60_000),
      createdAt: new Date(Date.now() - 60_000),
      updatedAt: new Date(),
    });

    expect(base.isActive()).toBe(true);

    const inactive = base.deactivate();
    expect(inactive.status).toBe('inactive');
    expect(inactive.isActive()).toBe(false);

    const resolved = base.resolve();
    expect(resolved.status).toBe('resolved');
    expect(resolved.endedAt).toBeInstanceOf(Date);
    expect(resolved.isActive()).toBe(false);

    const reactivated = resolved.reactivate();
    expect(reactivated.status).toBe('active');
    // endedAt is cleared (nullish)
    expect(reactivated.endedAt == null).toBe(true);
    expect(reactivated.isActive()).toBe(true);
  });

  it('isWithinEffectiveRadius returns true when distance <= radius', () => {
    const inc = Incident.fromRepository({
      incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
      tenantId,
      name: 'Test',
      location: 'POINT(0 0)',
      radiusMeters: 100,
      status: 'active',
      incidentCreationTimestamp: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(inc.isWithinEffectiveRadius(100)).toBe(true);
    expect(inc.isWithinEffectiveRadius(50)).toBe(true);
    expect(inc.isWithinEffectiveRadius(101)).toBe(false);
  });

  it('update preserves createdAt and changes updatedAt', () => {
    const created = Incident.create({
      tenantId,
      name: 'Name',
      location: 'POINT(1 1)',
      radiusMeters: 10,
      status: 'active',
    });

    const beforeUpdatedAt = created.updatedAt;
    const updated = created.update({ name: 'New Name' });

    expect(updated.name).toBe('New Name');
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(beforeUpdatedAt.getTime());
  });
});
