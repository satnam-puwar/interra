import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Polygon } from 'geojson';

export interface PerimeterAttributes {
  tenantId: UUID;
  incidentId: UUID;
  active: boolean;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: Polygon | null;
}

export class Perimeter extends Entity<PerimeterAttributes> {
  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get active(): boolean {
    return this.attributes.active;
  }

  get affectedArea(): number | null {
    return this.attributes.affectedArea;
  }

  get affectedAreaUnitOfMeasure(): string | null {
    return this.attributes.affectedAreaUnitOfMeasure;
  }

  get geom(): Polygon | null {
    return this.attributes.geom;
  }
}
