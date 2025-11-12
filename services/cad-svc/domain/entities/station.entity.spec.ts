import { describe, it, expect } from 'vitest';
import { Station } from './station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('Station entity', () => {
  it('creates successfully with minimal required fields', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    const station = Station.create(
      {
        title: 'Central Station',
        agencyId,
        tenantId,
      },
      {
        createdBy: actor,
        updatedBy: actor,
      },
    );

    expect(station).toBeInstanceOf(Station);
    expect(station.attributes.title).toBe('Central Station');
    expect(station.attributes.agencyId.attributes.value).toBe(agencyId.attributes.value);
    expect(station.attributes.version).toBe(1);
    expect(station.attributes.active).toBe(true);
    expect(station.attributes.status).toBe('Operational');
    expect(station.attributes.startDate).toBeNull();
    expect(station.attributes.endDate).toBeNull();
    expect(station.createdBy.attributes.value).toBe(actor.attributes.value);
  });

  it('throws when title is missing or empty', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    expect(() => Station.create({ title: '', agencyId, tenantId }, { createdBy: actor, updatedBy: actor })).toThrow(
      BadValueError,
    );
  });

  it('throws when agencyId is not provided', () => {
    const actor = new UUID();
    expect(() =>
      // @ts-expect-error force missing agency
      Station.create({ title: 'S1' }, { createdBy: actor, updatedBy: actor }),
    ).toThrow(BadValueError);
  });

  it('validates latitude/longitude presence and ranges', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();
    // lat provided without lon should fail
    expect(() =>
      Station.create({ title: 'S2', agencyId, tenantId, latitude: 10 }, { createdBy: actor, updatedBy: actor }),
    ).toThrow(BadValueError);

    // invalid latitude range
    expect(() =>
      Station.create(
        { title: 'S3', agencyId, tenantId, latitude: 120, longitude: 10 },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);

    // invalid longitude range
    expect(() =>
      Station.create(
        { title: 'S4', agencyId, tenantId, latitude: 10, longitude: 200 },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);
  });

  it('updateTitle updates title and touch metadata', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const updater = new UUID();
    const tenantId = new UUID();

    const station = Station.create({ title: 'Old', agencyId, tenantId }, { createdBy: actor, updatedBy: actor });

    station.updateTitle('New Title', updater);
    expect(station.attributes.title).toBe('New Title');
    expect(station.updatedBy.attributes.value).toBe(updater.attributes.value);
  });
});
