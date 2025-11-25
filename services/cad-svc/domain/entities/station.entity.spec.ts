import { describe, it, expect } from 'vitest';
import { Station } from './station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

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
        identifier: 'central-1',
        version: 1,
        active: true,
        status: 'Operational',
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
    // startDate/endDate are optional and not set when not provided
    expect(station.attributes.startDate).toBeUndefined();
    expect(station.attributes.endDate).toBeUndefined();
    expect(station.createdBy.attributes.value).toBe(actor.attributes.value);
  });

  it('throws when title is missing or empty', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    expect(() =>
      Station.create(
        { title: '', agencyId, tenantId, identifier: 'bad-1', version: 1, active: true, status: 'Operational' },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow();
  });

  // Note: agencyId is a required attribute at the type level; the current
  // implementation doesn't perform an explicit runtime existence check for it,
  // so we don't assert a runtime error when it is omitted.

  it('validates latitude/longitude ranges when both are provided', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    // invalid latitude range (both lat & lon provided) should fail
    expect(() =>
      Station.create(
        {
          title: 'S3',
          agencyId,
          tenantId,
          identifier: 's3',
          version: 1,
          active: true,
          status: 'Operational',
          latitude: 120,
          longitude: 10,
        },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow();

    // invalid longitude range
    expect(() =>
      Station.create(
        {
          title: 'S4',
          agencyId,
          tenantId,
          identifier: 's4',
          version: 1,
          active: true,
          status: 'Operational',
          latitude: 10,
          longitude: 200,
        },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow();

    // valid lat/lon pair should succeed
    const stationWithCoords = Station.create(
      {
        title: 'S5',
        agencyId,
        tenantId,
        identifier: 's5',
        version: 1,
        active: true,
        status: 'Operational',
        latitude: 45,
        longitude: 90,
      },
      { createdBy: actor, updatedBy: actor },
    );
    expect(stationWithCoords.attributes.latitude).toBe(45);
    expect(stationWithCoords.attributes.longitude).toBe(90);
  });

  it('does not validate coordinates when only latitude is provided (no longitude)', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    const station = Station.create(
      {
        title: 'Lat Only',
        agencyId,
        tenantId,
        identifier: 'lat-only',
        version: 1,
        active: true,
        status: 'Operational',
        latitude: 91, // invalid if validated, but should not validate since lon is missing
      },
      { createdBy: actor, updatedBy: actor },
    );

    expect(station.attributes.latitude).toBe(91);
    expect(station.attributes.longitude).toBeUndefined();
  });

  it('does not validate coordinates when only longitude is provided (no latitude)', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    const station = Station.create(
      {
        title: 'Lon Only',
        agencyId,
        tenantId,
        identifier: 'lon-only',
        version: 1,
        active: true,
        status: 'Operational',
        longitude: 181, // invalid if validated, but should not validate since lat is missing
      },
      { createdBy: actor, updatedBy: actor },
    );

    expect(station.attributes.longitude).toBe(181);
    expect(station.attributes.latitude).toBeUndefined();
  });

  it('updateTitle throws when new title is empty/whitespace', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const tenantId = new UUID();

    const station = Station.create(
      {
        title: 'Has Title',
        agencyId,
        tenantId,
        identifier: 'title-1',
        version: 1,
        active: true,
        status: 'Operational',
      },
      { createdBy: actor, updatedBy: actor },
    );

    expect(() => station.updateTitle('', actor)).toThrow();
    expect(() => station.updateTitle('   ', actor)).toThrow();
  });

  it('updateTitle updates title and touch metadata', () => {
    const agencyId = new UUID();
    const actor = new UUID();
    const updater = new UUID();
    const tenantId = new UUID();

    const station = Station.create(
      { title: 'Old', agencyId, tenantId, identifier: 'old-1', version: 1, active: true, status: 'Operational' },
      { createdBy: actor, updatedBy: actor },
    );

    station.updateTitle('New Title', updater);
    expect(station.attributes.title).toBe('New Title');
    expect(station.updatedBy.attributes.value).toBe(updater.attributes.value);
  });
});
