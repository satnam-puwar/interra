import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface JurisdictionAttributes {
  tenantId: UUID;
  value: string;
  description?: string | null;
  version: number;
  status: boolean; // active/inactive flag from table
  jurisdictionType: UUID; // foreign key reference
  geometryStyle: UUID; // foreign key reference
  geom?: object | null; // spatial representation
  parentId?: UUID | null; // parent jurisdiction type id (hierarchical)
}

export class Jurisdiction extends Entity<JurisdictionAttributes> {
  static create(attrs: JurisdictionAttributes, metadata: EntityMetadata): Jurisdiction {
    if (!attrs.value || attrs.value.trim().length === 0) {
      throw new BadValueError('jurisdiction value is required');
    }
    if (attrs.version <= 0) {
      throw new BadValueError('version must be positive');
    }
    const attributes: JurisdictionAttributes = {
      tenantId: attrs.tenantId,
      value: attrs.value,
      description: attrs.description ?? null,
      version: attrs.version,
      status: attrs.status,
      jurisdictionType: attrs.jurisdictionType,
      geometryStyle: attrs.geometryStyle,
      geom: attrs.geom ?? null,
      parentId: attrs.parentId ?? null,
    };
    return new Jurisdiction(attributes, metadata);
  }
}
