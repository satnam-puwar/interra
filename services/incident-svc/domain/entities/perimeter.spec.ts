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
        affectedArea: null,
        affectedAreaUnitOfMeasure: null,
        geom: null,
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
    expect(perimeter.affectedArea).toBeNull();
    expect(perimeter.affectedAreaUnitOfMeasure).toBeNull();
    expect(perimeter.geom).toBeNull();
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
});
