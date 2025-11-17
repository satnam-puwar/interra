import { describe, it, expect } from 'vitest';
import { Perimeter } from './perimeter';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Polygon } from 'geojson';

describe('Perimeter Entity', () => {
  const tenantId = new UUID();
  const incidentId = new UUID();
  const userId = new UUID();
  const perimeterId = new UUID();

  const mockPolygon: Polygon = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ],
    ],
  };

  it('should create a perimeter with all fields', () => {
    const perimeter = new Perimeter(
      {
        tenantId,
        incidentId,
        active: true,
        affectedArea: 1000.5,
        affectedAreaUnitOfMeasure: 'acres',
        geom: mockPolygon,
      },
      {
        id: perimeterId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(perimeter).toBeInstanceOf(Perimeter);
    expect(perimeter.tenantId).toBe(tenantId);
    expect(perimeter.incidentId).toBe(incidentId);
    expect(perimeter.active).toBe(true);
    expect(perimeter.affectedArea).toBe(1000.5);
    expect(perimeter.affectedAreaUnitOfMeasure).toBe('acres');
    expect(perimeter.geom).toBe(mockPolygon);
  });

  it('should create a perimeter with null optional fields', () => {
    const perimeter = new Perimeter(
      {
        tenantId,
        incidentId,
        active: false,
      },
      {
        id: perimeterId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(perimeter.active).toBe(false);
    expect(perimeter.affectedArea).toBeUndefined();
    expect(perimeter.affectedAreaUnitOfMeasure).toBeUndefined();
    expect(perimeter.geom).toBeUndefined();
  });

  it('should have proper getters', () => {
    const perimeter = new Perimeter(
      {
        tenantId,
        incidentId,
        active: true,
        affectedArea: 500.25,
        affectedAreaUnitOfMeasure: 'hectares',
        geom: mockPolygon,
      },
      {
        id: perimeterId,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    expect(perimeter.tenantId).toBeInstanceOf(UUID);
    expect(perimeter.incidentId).toBeInstanceOf(UUID);
    expect(typeof perimeter.active).toBe('boolean');
    expect(typeof perimeter.affectedArea).toBe('number');
    expect(typeof perimeter.affectedAreaUnitOfMeasure).toBe('string');
    expect(perimeter.geom).toHaveProperty('type', 'Polygon');
  });

  describe('updateName', () => {
    it('should update name', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateName('Perimeter A', userId);
      expect(perimeter.name).toBe('Perimeter A');
    });

    it('should allow clearing name', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
          name: 'Old Name',
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateName(undefined, userId);
      expect(perimeter.name).toBeUndefined();
    });
  });

  describe('updateDescription', () => {
    it('should update description', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateDescription('Test description', userId);
      expect(perimeter.description).toBe('Test description');
    });

    it('should allow clearing description', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
          description: 'Old description',
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateDescription(undefined, userId);
      expect(perimeter.description).toBeUndefined();
    });
  });

  describe('updateActive', () => {
    it('should update active status', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: false,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateActive(true, userId);
      expect(perimeter.active).toBe(true);
    });
  });

  describe('updateAffectedArea', () => {
    it('should update affected area', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateAffectedArea(1500.75, userId);
      expect(perimeter.affectedArea).toBe(1500.75);
    });

    it('should allow clearing affected area', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
          affectedArea: 1000,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateAffectedArea(undefined, userId);
      expect(perimeter.affectedArea).toBeUndefined();
    });
  });

  describe('updateAffectedAreaUnitOfMeasure', () => {
    it('should update unit of measure', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateAffectedAreaUnitOfMeasure('hectares', userId);
      expect(perimeter.affectedAreaUnitOfMeasure).toBe('hectares');
    });

    it('should allow clearing unit of measure', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
          affectedAreaUnitOfMeasure: 'acres',
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateAffectedAreaUnitOfMeasure(undefined, userId);
      expect(perimeter.affectedAreaUnitOfMeasure).toBeUndefined();
    });
  });

  describe('updateGeometry', () => {
    it('should update geometry', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateGeometry(mockPolygon, userId);
      expect(perimeter.geom).toEqual(mockPolygon);
    });

    it('should allow clearing geometry', () => {
      const perimeter = new Perimeter(
        {
          tenantId,
          incidentId,
          active: true,
          geom: mockPolygon,
        },
        {
          id: perimeterId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        },
      );

      perimeter.updateGeometry(undefined, userId);
      expect(perimeter.geom).toBeUndefined();
    });
  });
});
