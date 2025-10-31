import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Polygon } from 'geojson';

export interface PerimeterAttributes {
  tenantId: UUID;
  incidentId: UUID;
  active: boolean;
  affectedArea?: number | undefined;
  affectedAreaUnitOfMeasure?: string | undefined;
  geom?: Polygon | undefined;
  name?: string | undefined;
  description?: string | undefined;
}

export class Perimeter extends Entity<PerimeterAttributes> {
  static create(
    attributes: PerimeterAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): Perimeter {
    return new Perimeter(attributes, {
      createdBy,
      updatedBy,
    });
  }
  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get active(): boolean {
    return this.attributes.active;
  }

  get affectedArea(): number | undefined {
    return this.attributes.affectedArea;
  }

  get affectedAreaUnitOfMeasure(): string | undefined {
    return this.attributes.affectedAreaUnitOfMeasure;
  }

  get geom(): Polygon | undefined {
    return this.attributes.geom;
  }

  get name(): string | undefined {
    return this.attributes.name;
  }

  get description(): string | undefined {
    return this.attributes.description;
  }
}
