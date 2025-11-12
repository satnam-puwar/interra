import { vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Station } from '@domain/entities/station.entity';
import type { CadServiceMediator } from '@src/bootstrap';

// Common test ids
export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

export function createMockStation(overrides: Partial<Parameters<typeof Station.create>[0]> = {}): Station {
  const now = new Date();
  return Station.create(
    {
      // include tenantId on test fixtures so response mapping includes it
      tenantId: tenant1Id,
      title: overrides.title ?? 'Test Station',
      description: overrides.description ?? 'Station for testing',
      identifier: overrides.identifier ?? 'TS-001',
      agencyId: overrides.agencyId ?? new UUID(),
      jurisdictionLevel1Id: overrides.jurisdictionLevel1Id ?? null,
      jurisdictionLevel2Id: overrides.jurisdictionLevel2Id ?? null,
      jurisdictionLevel3Id: overrides.jurisdictionLevel3Id ?? null,
      jurisdictionLevel4Id: overrides.jurisdictionLevel4Id ?? null,
      address1: overrides.address1 ?? null,
      address2: overrides.address2 ?? null,
      city: overrides.city ?? null,
      state: overrides.state ?? null,
      postalCode: overrides.postalCode ?? null,
      country: overrides.country ?? null,
      latitude: typeof overrides.latitude === 'number' ? overrides.latitude : null,
      longitude: typeof overrides.longitude === 'number' ? overrides.longitude : null,
      startDate: overrides.startDate ?? null,
      endDate: overrides.endDate ?? null,
      staffingLevel: overrides.staffingLevel ?? null,
      version: overrides.version ?? 1,
      active: overrides.active ?? true,
      status: overrides.status ?? 'Operational',
    },
    {
      id: new UUID(),
      createdAt: now,
      createdBy: user1Id,
      updatedAt: now,
      updatedBy: user1Id,
    },
  );
}

export function buildMockMediator(returnValue: unknown = undefined): CadServiceMediator {
  const mediator = {
    execute: vi.fn().mockResolvedValue(returnValue),
  } as unknown as CadServiceMediator;

  return mediator;
}

export function createMockStationRepository(): {
  save: ReturnType<typeof vi.fn>;
  agencyExists: ReturnType<typeof vi.fn>;
  regionExists: ReturnType<typeof vi.fn>;
  stateExists: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(),
    agencyExists: vi.fn().mockResolvedValue(true),
    regionExists: vi.fn().mockResolvedValue(true),
    stateExists: vi.fn().mockResolvedValue(true),
  };
}

export const validPayloadWithCoords = {
  name: 'Station With Coords',
  agencyId: new UUID().attributes.value,
  identifier: 'TS-COORD-1',
  latitude: 34.05,
  longitude: -118.25,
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
