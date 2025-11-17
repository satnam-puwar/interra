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
  static create(attributes: PerimeterAttributes, createdBy: UUID, updatedBy: UUID): Perimeter {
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

  updateName(name: string | undefined, actorId: UUID): void {
    if (name !== undefined) {
      this.attributes.name = name;
    } else {
      delete this.attributes.name;
    }
    this.touch(actorId);
  }

  updateDescription(description: string | undefined, actorId: UUID): void {
    if (description !== undefined) {
      this.attributes.description = description;
    } else {
      delete this.attributes.description;
    }
    this.touch(actorId);
  }

  updateActive(active: boolean, actorId: UUID): void {
    this.attributes.active = active;
    this.touch(actorId);
  }

  updateAffectedArea(affectedArea: number | undefined, actorId: UUID): void {
    if (affectedArea !== undefined) {
      this.attributes.affectedArea = affectedArea;
    } else {
      delete this.attributes.affectedArea;
    }
    this.touch(actorId);
  }

  updateAffectedAreaUnitOfMeasure(unit: string | undefined, actorId: UUID): void {
    if (unit !== undefined) {
      this.attributes.affectedAreaUnitOfMeasure = unit;
    } else {
      delete this.attributes.affectedAreaUnitOfMeasure;
    }
    this.touch(actorId);
  }

  updateGeometry(geom: Polygon | undefined, actorId: UUID): void {
    if (geom !== undefined) {
      this.attributes.geom = geom;
    } else {
      delete this.attributes.geom;
    }
    this.touch(actorId);
  }
}
