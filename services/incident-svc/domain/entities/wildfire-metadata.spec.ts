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

  describe('updateCause', () => {
    it('should update cause', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateCause(causeId, userId);
      expect(metadata.cause).toBe(causeId);
    });

    it('should allow clearing cause', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          cause: causeId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateCause(undefined, userId);
      expect(metadata.cause).toBeUndefined();
    });
  });

  describe('updateAcresBurned', () => {
    it('should update acres burned', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateAcresBurned(1000, userId);
      expect(metadata.acresBurned).toBe(1000);
    });

    it('should allow clearing acres burned', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          acresBurned: 5000,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateAcresBurned(undefined, userId);
      expect(metadata.acresBurned).toBeUndefined();
    });
  });

  describe('updateFuelType', () => {
    it('should update fuel type', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateFuelType('Brush', userId);
      expect(metadata.fuelType).toBe('Brush');
    });

    it('should allow clearing fuel type', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          fuelType: 'Timber',
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateFuelType(undefined, userId);
      expect(metadata.fuelType).toBeUndefined();
    });
  });

  describe('updateContainmentPercentage', () => {
    it('should update containment percentage', () => {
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

      metadata.updateContainmentPercentage(75, userId);
      expect(metadata.containmentPercentage).toBe(75);
    });
  });

  describe('updateExpectedFullContainmentDate', () => {
    it('should update expected full containment date', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      const date = new Date('2025-12-31');
      metadata.updateExpectedFullContainmentDate(date, userId);
      expect(metadata.expectedFullContainmentDate).toBe(date);
    });

    it('should allow clearing expected full containment date', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
          expectedFullContainmentDate: new Date('2025-12-31'),
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateExpectedFullContainmentDate(undefined, userId);
      expect(metadata.expectedFullContainmentDate).toBeUndefined();
    });
  });

  describe('updateControlDate', () => {
    it('should update control date', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      const date = new Date('2025-12-25');
      metadata.updateControlDate(date, userId);
      expect(metadata.controlDate).toBe(date);
    });

    it('should allow clearing control date', () => {
      const metadata = new WildfireMetadata(
        {
          tenantId,
          incidentId,
          containmentPercentage: 50,
          controlDate: new Date('2025-12-25'),
        },
        {
          id: metadataId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      metadata.updateControlDate(undefined, userId);
      expect(metadata.controlDate).toBeUndefined();
    });
  });
});
