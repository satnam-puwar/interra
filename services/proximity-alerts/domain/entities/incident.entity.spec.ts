import { describe, it, expect } from 'vitest';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Incident, type IncidentAttributes } from './incident.entity';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

// Minimal test doubles for payloads
const tenantId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
const actorId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

describe('Incident entity', () => {
  it('creates a valid incident and trims name', () => {
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    const payload = {
      tenantId,
      name: '  Fire near river  ',
      location: 'POINT(-122.4194 37.7749)', // San Francisco coordinates
      radiusMeters: 500,
      status: 'active' as const,
      // other optional fields omitted
      metadata: { severity: 'high' },
    };

    const inc = Incident.create(payload, actorId, createdAt);

    expect(inc.incidentId).toBeInstanceOf(UUID);
    expect(inc.tenantId).toEqual(tenantId);
    expect(inc.name).toBe('Fire near river');
    expect(inc.location).toBe('POINT(-122.4194 37.7749)');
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
    expect(() => Incident.create(payload, actorId)).toThrow(BadValueError);
  });

  it('throws when radiusMeters <= 0', () => {
    const payload = {
      tenantId,
      name: 'Test',
      location: 'POINT(1 1)',
      radiusMeters: 0,
      status: 'inactive' as const,
    };
    expect(() => Incident.create(payload, actorId)).toThrow(BadValueError);
  });

  it('isActive reflects status and endedAt', () => {
    const attributes: IncidentAttributes = {
      tenantId,
      name: 'Test',
      location: 'POINT(0 0)',
      radiusMeters: 100,
      status: 'active',
      incidentCreationTimestamp: new Date(Date.now() - 60_000),
    };
    const metadata: EntityMetadata = {
      id: new UUID('11111111-1111-4111-8111-111111111111'),
      createdAt: new Date(Date.now() - 60_000),
      updatedAt: new Date(),
      createdBy: actorId,
      updatedBy: actorId,
    };
    const base = new Incident(attributes, metadata);

    expect(base.isActive()).toBe(true);

    const inactive = base.deactivate(actorId);
    expect(inactive.status).toBe('inactive');
    expect(inactive.isActive()).toBe(false);

    const resolved = base.resolve(actorId);
    expect(resolved.status).toBe('resolved');
    expect(resolved.endedAt).toBeInstanceOf(Date);
    expect(resolved.isActive()).toBe(false);

    const reactivated = resolved.reactivate(actorId);
    expect(reactivated.status).toBe('active');
    // endedAt is cleared (nullish)
    expect(reactivated.endedAt == null).toBe(true);
    expect(reactivated.isActive()).toBe(true);
  });

  it('isWithinEffectiveRadius returns true when distance <= radius', () => {
    const attributes: IncidentAttributes = {
      tenantId,
      name: 'Test',
      location: 'POINT(0 0)',
      radiusMeters: 100,
      status: 'active',
      incidentCreationTimestamp: new Date(),
    };
    const metadata: EntityMetadata = {
      id: new UUID('11111111-1111-4111-8111-111111111111'),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: actorId,
      updatedBy: actorId,
    };
    const inc = new Incident(attributes, metadata);
    expect(inc.isWithinEffectiveRadius(100)).toBe(true);
    expect(inc.isWithinEffectiveRadius(50)).toBe(true);
    expect(inc.isWithinEffectiveRadius(101)).toBe(false);
  });

  it('update preserves createdAt and changes updatedAt', () => {
    const created = Incident.create(
      {
        tenantId,
        name: 'Name',
        location: 'POINT(1 1)',
        radiusMeters: 10,
        status: 'active',
      },
      actorId,
    );

    const beforeUpdatedAt = created.updatedAt;
    const updated = created.update({ name: 'New Name' }, actorId);

    expect(updated.name).toBe('New Name');
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(beforeUpdatedAt.getTime());
  });

  it('throws when location format is invalid on create', () => {
    const payload = {
      tenantId,
      name: 'Test',
      location: 'INVALID',
      radiusMeters: 10,
      status: 'active' as const,
    };
    expect(() => Incident.create(payload, actorId)).toThrow();
  });

  it('update throws when location is explicitly set to null', () => {
    const created = Incident.create(
      {
        tenantId,
        name: 'Name',
        location: 'POINT(1 1)',
        radiusMeters: 10,
        status: 'active',
      },
      actorId,
    );
    expect(() => created.update({ location: null }, actorId)).toThrow();
  });

  it('update accepts new valid location and radius', () => {
    const created = Incident.create(
      {
        tenantId,
        name: 'Name',
        location: 'POINT(1 1)',
        radiusMeters: 10,
        status: 'active',
      },
      actorId,
    );
    const updated = created.update({ location: 'POINT(2 2)', radiusMeters: 25 }, actorId);
    expect(updated.location).toBe('POINT(2 2)');
    expect(updated.radiusMeters).toBe(25);
  });

  it('toPlainObject returns serializable values', () => {
    const inc = Incident.create(
      {
        tenantId,
        name: 'Serialize',
        location: 'POINT(0 0)',
        radiusMeters: 5,
        status: 'inactive',
      },
      actorId,
    );
    const plain = inc.toPlainObject();
    expect(plain.tenantId).toEqual(tenantId);
    expect(plain.name).toBe('Serialize');
    expect(plain.location).toBe('POINT(0 0)');
    expect(plain.radiusMeters).toBe(5);
    expect(plain.status).toBe('inactive');
  });
});
