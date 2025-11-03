import { describe, it, expect } from 'vitest';
import { WildfireMetadata } from './wildfire-metadata';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('WildfireMetadata Entity', () => {
  const tenantId = new UUID();
  const incidentId = new UUID();
  const causeId = new UUID();
  const userId = new UUID();
  const metadataId = new UUID();

  it('should create wildfire metadata with all fields', () => {
    const expectedContainmentDate = new Date('2024-12-31');
    const controlDate = new Date('2024-12-25');
    const metadata = new WildfireMetadata(
      {
        tenantId,
        incidentId,
        cause: causeId,
        acresBurned: 5000,
        fuelType: 'Mixed',
        containmentPercentage: 75.5,
        expectedFullContainmentDate: expectedContainmentDate,
        controlDate,
      },
      {
        id: metadataId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(metadata).toBeInstanceOf(WildfireMetadata);
    expect(metadata.tenantId).toBe(tenantId);
    expect(metadata.incidentId).toBe(incidentId);
    expect(metadata.cause).toBe(causeId);
    expect(metadata.acresBurned).toBe(5000);
    expect(metadata.fuelType).toBe('Mixed');
    expect(metadata.containmentPercentage).toBe(75.5);
    expect(metadata.expectedFullContainmentDate).toBe(expectedContainmentDate);
    expect(metadata.controlDate).toBe(controlDate);
  });

  it('should create wildfire metadata with null optional fields', () => {
    const metadata = new WildfireMetadata(
      {
        tenantId,
        incidentId,
        containmentPercentage: 0,
      },
      {
        id: metadataId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(metadata.cause).toBeUndefined();
    expect(metadata.acresBurned).toBeUndefined();
    expect(metadata.fuelType).toBeUndefined();
    expect(metadata.containmentPercentage).toBe(0);
    expect(metadata.expectedFullContainmentDate).toBeUndefined();
    expect(metadata.controlDate).toBeUndefined();
  });

  it('should have proper getters', () => {
    const metadata = new WildfireMetadata(
      {
        tenantId,
        incidentId,
        cause: causeId,
        acresBurned: 1500,
        fuelType: 'Grass',
        containmentPercentage: 50,
        expectedFullContainmentDate: new Date(),
        controlDate: new Date(),
      },
      {
        id: metadataId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(metadata.tenantId).toBeInstanceOf(UUID);
    expect(metadata.incidentId).toBeInstanceOf(UUID);
    expect(metadata.cause).toBeInstanceOf(UUID);
    expect(typeof metadata.acresBurned).toBe('number');
    expect(typeof metadata.fuelType).toBe('string');
    expect(typeof metadata.containmentPercentage).toBe('number');
    expect(metadata.expectedFullContainmentDate).toBeInstanceOf(Date);
    expect(metadata.controlDate).toBeInstanceOf(Date);
  });

  it('should handle zero containment percentage', () => {
    const metadata = new WildfireMetadata(
      {
        tenantId,
        incidentId,
        containmentPercentage: 0,
      },
      {
        id: metadataId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(metadata.containmentPercentage).toBe(0);
  });

  it('should handle 100% containment', () => {
    const metadata = new WildfireMetadata(
      {
        tenantId,
        incidentId,
        cause: causeId,
        acresBurned: 2500,
        fuelType: 'Timber',
        containmentPercentage: 100,
      },
      {
        id: metadataId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(metadata.containmentPercentage).toBe(100);
  });
});
