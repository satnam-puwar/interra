import { describe, it, expect } from 'vitest';
import { createMockStation } from '../../tests/fixtures';
import { mapStationResponseToDTO } from './shared.schema';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('mapStationResponseToDTO', () => {
  it('maps a minimal station to DTO with only required fields', () => {
    const agencyId = new UUID();

    const station = createMockStation({
      agencyId,
      title: 'Minimal Station',
      identifier: '12hhy',
      jurisdictions: [],
      version: 1,
      active: true,
      status: 'Operational',
    });

    const dto = mapStationResponseToDTO(station);

    expect(dto).toBeDefined();
    expect(dto.id).toBe(station.id.attributes.value);
    expect(dto.attributes.name).toBe('Minimal Station');
    expect(dto.attributes.agencyId).toBe(agencyId.attributes.value);

    // Optional fields reflect defaults from the fixture
    expect(dto.attributes.description).toBe('Station for testing');
    expect(dto.attributes.identifier).toBe('12hhy');
    // mapper returns the jurisdictions payload (empty by default)
    expect(dto.attributes.jurisdictions).toEqual([]);
    expect(dto.attributes.latitude).toBeUndefined();
    expect(dto.attributes.longitude).toBeUndefined();
  });

  it('maps a fully populated station to DTO including dates, coords and ids', () => {
    const agencyId = new UUID();
    const j1 = new UUID();
    const j2 = new UUID();
    const stateId = new UUID();
    const countryId = new UUID();

    const station = createMockStation({
      agencyId,
      title: 'Full Station',
      description: 'Full description',
      identifier: 'FULL-1',
      jurisdictions: [j1, j2],
      startDate: new Date('2020-01-01T00:00:00.000Z'),
      endDate: new Date('2021-01-01T00:00:00.000Z'),
      address1: '1 Test Way',
      address2: 'Suite 100',
      city: 'Testville',
      state: stateId,
      postalCode: '12345',
      country: countryId,
      latitude: 12.345,
      longitude: -98.765,
      staffingLevel: 42,
      version: 2,
      active: false,
      status: 'Under Construction',
    });

    const jurisdictionsPayload = [
      { level: 1, id: j1.attributes.value },
      { level: 2, id: j2.attributes.value },
    ];

    const dto = mapStationResponseToDTO(station, jurisdictionsPayload);

    expect(dto).toBeDefined();
    expect(dto.id).toBe(station.id.attributes.value);
    expect(dto.attributes.name).toBe('Full Station');
    expect(dto.attributes.description).toBe('Full description');
    expect(dto.attributes.identifier).toBe('FULL-1');
    // mapper exposes the jurisdictions array when a payload is provided
    expect(dto.attributes.jurisdictions).toEqual(jurisdictionsPayload);
    expect(dto.attributes.startDate).toBe(new Date('2020-01-01T00:00:00.000Z').toISOString());
    expect(dto.attributes.endDate).toBe(new Date('2021-01-01T00:00:00.000Z').toISOString());
    expect(dto.attributes.address1).toBe('1 Test Way');
    expect(dto.attributes.address2).toBe('Suite 100');
    expect(dto.attributes.city).toBe('Testville');
    expect(dto.attributes.state).toBe(stateId.attributes.value);
    expect(dto.attributes.postalCode).toBe('12345');
    expect(dto.attributes.country).toBe(countryId.attributes.value);
    expect(dto.attributes.latitude).toBeCloseTo(12.345, 6);
    expect(dto.attributes.longitude).toBeCloseTo(-98.765, 6);
    expect(dto.attributes.staffingLevel).toBe(42);
    expect(dto.attributes.active).toBe(false);
    expect(dto.attributes.version).toBe(2);
    expect(dto.attributes.status).toBe('Under Construction');
  });
});
