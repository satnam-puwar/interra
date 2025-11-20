import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { RawEntity, TransformedEntity } from '@domain/schemas/configuration.schemas';

export interface ODSEntityAttributes {
  integrationId: UUID;
  externalId: string;
  rawEntity: RawEntity;
  transformedEntity: TransformedEntity;
}

export class ODSEntity extends Entity<ODSEntityAttributes> {
  static create(
    attributes: ODSEntityAttributes,
    entityMetadata?: Partial<EntityMetadata>,
  ): ODSEntity {
    const metadata: EntityMetadata = {
      id: entityMetadata?.id ?? new UUID(crypto.randomUUID()),
      createdAt: entityMetadata?.createdAt ?? new Date(),
      updatedAt: entityMetadata?.updatedAt ?? new Date(),
      createdBy: entityMetadata?.createdBy ?? attributes.integrationId,
      updatedBy: entityMetadata?.updatedBy ?? attributes.integrationId,
      isDeleted: entityMetadata?.isDeleted ?? false,
    };

    return new ODSEntity(attributes, metadata);
  }
}
