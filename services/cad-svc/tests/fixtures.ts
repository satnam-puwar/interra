import { vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Station } from '@domain/entities/station.entity';
import type { CadServiceMediator } from '@src/bootstrap';

// Common test ids
export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

export function createMockStation(overrides: Partial<Parameters<typeof Station.create>[0]> = {}): Station {
  const now = new Date();
  const attrs: Parameters<typeof Station.create>[0] = {
    tenantId: overrides.tenantId ?? tenant1Id,
    title: overrides.title ?? 'Test Station',
    description: overrides.description ?? 'Station for testing',
    identifier: overrides.identifier ?? '12hhy',
    agencyId: overrides.agencyId ?? new UUID(),
    jurisdictions: overrides.jurisdictions ?? [],
    version: overrides.version ?? 1,
    active: overrides.active ?? true,
    status: overrides.status ?? 'Operational',
  };

  if (overrides.address1 !== undefined) attrs.address1 = overrides.address1;
  if (overrides.address2 !== undefined) attrs.address2 = overrides.address2;
  if (overrides.city !== undefined) attrs.city = overrides.city;
  if (overrides.state !== undefined) attrs.state = overrides.state;
  if (overrides.postalCode !== undefined) attrs.postalCode = overrides.postalCode;
  if (overrides.country !== undefined) attrs.country = overrides.country;
  if (overrides.latitude !== undefined) attrs.latitude = overrides.latitude;
  if (overrides.longitude !== undefined) attrs.longitude = overrides.longitude;
  if (overrides.staffingLevel !== undefined) attrs.staffingLevel = overrides.staffingLevel;
  if (overrides.startDate !== undefined) attrs.startDate = overrides.startDate;
  if (overrides.endDate !== undefined) attrs.endDate = overrides.endDate;

  return Station.create(attrs, {
    id: new UUID(),
    createdAt: now,
    createdBy: user1Id,
    updatedAt: now,
    updatedBy: user1Id,
  });
}

export function buildMockMediator(returnValue: unknown = undefined): CadServiceMediator {
  function wrap(val: unknown): unknown {
    if (val !== null && typeof val !== 'object') return val;
    const asObj = val as Record<string, unknown>;
    // detect Station-like by presence of attributes property
    if (asObj.attributes !== null && asObj.attributes !== undefined) return { station: val, jurisdictionDetails: [] };
    if ('station' in asObj) return val;
    return val;
  }

  const mediator = {
    execute: vi.fn().mockResolvedValue(wrap(returnValue)),
  } as unknown as CadServiceMediator;

  return mediator;
}

export function createMockStationRepository(): {
  save: ReturnType<typeof vi.fn>;
  agencyExists: ReturnType<typeof vi.fn>;
  regionExists: ReturnType<typeof vi.fn>;
  stateExists: ReturnType<typeof vi.fn>;
  jurisdictionExists: ReturnType<typeof vi.fn>;
  getJurisdictionByIds: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(),
    agencyExists: vi.fn().mockResolvedValue(true),
    regionExists: vi.fn().mockResolvedValue(true),
    stateExists: vi.fn().mockResolvedValue(true),
    jurisdictionExists: vi.fn().mockResolvedValue(true),
    getJurisdictionByIds: vi.fn().mockResolvedValue([]),
  };
}

export const validPayloadWithCoords = {
  name: 'Station With Coords',
  agencyId: new UUID().attributes.value,
  identifier: 'TS-COORD-1',
  coordinate: {
    wkid: 4326,
    coordinate: { lat: 34.05, lon: -118.25 },
  },
};

export const validPayloadWithAddress = {
  name: 'Station With Address',
  agencyId: new UUID().attributes.value,
  identifier: 'TS-ADDR-1',
  address1: '123 Main St',
  city: 'Los Angeles',
  state: new UUID().attributes.value,
  postalCode: '90001',
  country: new UUID().attributes.value,
};
